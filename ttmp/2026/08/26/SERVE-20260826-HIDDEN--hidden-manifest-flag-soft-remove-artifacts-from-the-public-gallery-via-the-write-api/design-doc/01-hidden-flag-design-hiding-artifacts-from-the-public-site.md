---
title: Hidden flag design — hiding artifacts from the public site
doc-type: design-doc
topics: [serve-artifacts, claude-artifacts, http-api, auth, backend]
status: draft
intent: long-term
---

# Hidden flag: soft-remove artifacts from the public gallery

## 1. Problem and scope

The live site `https://artifacts.yolo.scapegoat.dev` exposes every artifact in the
corpus PVC at `/artifacts/<uuid>/artifacts/<file>`. Today there is **no way** to
remove or hide a single artifact without `kubectl exec` access to delete the file
on the PVC, and no way at all through the HTTP API:

- There is no `DELETE` route for artifacts (`pkg/server/server.go` only has DELETE
  for collections/favorites/tags).
- `ArtifactManifest` (`pkg/artifacts/manifest.go`) has no
  `hidden`/`private`/`visibility` field, and the loader uses
  `DisallowUnknownFields()`, so `PATCH /api/manifest/{name}` with `{"hidden":true}`
  is rejected with 400.

We want an operator who holds the **write token** (the only credential the API
knows) to hide an artifact from the public site — including the direct URL
`/artifact/{name}` — and to un-hide it later, with no `kubectl` and no image
rebuild.

## 2. Goals / non-goals

Goals:

- Add a `hidden` boolean to the artifact manifest.
- Hidden artifacts disappear from the public index, search, search-index, and
  all per-request render routes (view, artifact page, raw, jsx, compiled, thumb,
  source). The direct URL the operator wants gone returns 404.
- Hidden is settable/clearable through the existing `PATCH /api/manifest/{name}`
  (and `PUT`, and the push `manifest`), gated by the write token.
- An operator with the write token can still **list and inspect** hidden
  artifacts (`GET /api/artifacts?include_hidden=true`, `GET /api/artifact/{name}`)
  so a hidden artifact is never unrecoverable through the API.

Non-goals:

- Per-user visibility / RBAC. There is one shared write token; reads are open.
- A hide/un-hide button in the HTML UI (the UI has no token). Operators use the
  JSON API + `curl`.
- Hiding at the conversation level. `hidden` is per-artifact.

## 3. Design

### 3.1 Data model

`pkg/artifacts/manifest.go`:

```go
type ArtifactManifest struct {
    Title        string         `json:"title"`
    Description  string         `json:"description"`
    Tags         []string       `json:"tags"`
    OriginalDate string         `json:"original_date"`
    Links        []ArtifactLink `json:"links"`
    Imports      map[string]string `json:"imports"`
    Hidden       bool           `json:"hidden"` // NEW
}
```

`Hidden` is a plain bool. Default (zero value) is `false`, so **every existing
manifest stays visible** with no migration. `DisallowUnknownFields()` keeps
rejecting unknown fields, but `hidden` is now known.

`pkg/artifacts/scanner.go`:

- `Artifact` gets `Hidden bool`.
- `applyManifest` copies it: `a.Hidden = m.Hidden`.
- `Scan()` and `FindByName()` keep returning **all** artifacts (hidden included).
  This is deliberate: the write API must be able to locate a hidden artifact to
  un-hide it, so the hidden check is **not** baked into the scan.

No validation is added for `Hidden` (a bool needs none).

### 3.2 Index (`pkg/server/index.go`)

The in-memory `searchIndex` keeps **all** entries (hidden included) in
`ix.entries`. This lets `hashByName` (thumbnail cache key) and a new `isHidden`
lookup work for hidden artifacts without a rescan. Public-facing methods filter:

- `artifactList()` (index page, `search-index.json`, thumbnail backfill): skip
  `e.art.Hidden`.
- `search()` / `matches()`: a hidden entry fails `matches()` unless
  `q.IncludeHidden` is set, so hidden artifacts leave both the result set and
  every facet count.
- `hashByName()`: unchanged (returns the hash for hidden too; the thumb handler
  404s on hidden before rendering).
- NEW `isHidden(name) bool`: returns `true` iff a named entry exists and is
  hidden. Used by the hot read paths (`handleThumb`, `handleArtifactJSON`) to
  avoid a full rescan.
- `searchQuery` gains `IncludeHidden bool`.

### 3.3 Read routes — 404 on hidden

A helper in `pkg/server/artifactapi.go`:

```go
var ErrArtifactHidden = errors.New("artifact is hidden")

// findPublicArtifact resolves name and returns ErrArtifactHidden when the
// artifact is marked hidden, so public read routes return 404 for hidden
// artifacts. The write API uses scanner.FindByName directly so hidden
// artifacts can still be managed (notably un-hidden).
func (s *Server) findPublicArtifact(name string) (*artifacts.Artifact, error) {
    art, err := s.scanner.FindByName(name)
    if err != nil {
        return nil, err
    }
    if art.Hidden {
        return nil, ErrArtifactHidden
    }
    return art, nil
}
```

Routes switched from `scanner.FindByName` to `findPublicArtifact` (treat the
error as 404):

| Route | Handler | File |
|-------|---------|------|
| `GET /view/{name}` | `handleView` | server.go |
| `GET /raw/{name}` | `handleRaw` | server.go |
| `GET /jsx/{name}` | `handleJSX` | server.go |
| `GET /compiled/{name}` | `handleCompiledJSX` | server.go |
| `GET /artifact/{name}` | `handleArtifactPage` | server.go |
| `GET /api/source/{name}` | `handleArtifactSource` | artifactapi.go |

`GET /thumb/{name}` (`handleThumb`) is hot and does not scan on the common path,
so it checks `s.index.isHidden(name)` up front and 404s.

`GET /api/artifact/{name}` (`handleArtifactJSON`) 404s on hidden **unless** the
request presents the write token (operator inspection). It uses
`writeArtifactView`, which is **not** gated (it is also the response shape for
the manifest PUT/PATCH and push handlers, which must return a hidden artifact's
view to the operator who just hid it).

### 3.4 Write routes — ungated, can manage hidden

These keep using `scanner.FindByName` directly so hidden artifacts remain
manageable:

- `PATCH /api/manifest/{name}` (`handleManifestPatch`): `manifestPatch` gains
  `Hidden *bool json:"hidden"`; merge `if patch.Hidden != nil { m.Hidden =
  *patch.Hidden }`.
- `PUT /api/manifest/{name}` (`handleManifestPut`): takes a full
  `ArtifactManifest` (now has `Hidden`) — no code change.
- `POST /api/artifacts` (`handleArtifactPush`): `pushRequest.Manifest` is a full
  `ArtifactManifest` — no code change; a push can create an already-hidden
  artifact.
- `POST /thumb/{name}`, `POST /api/thumb/rerender/{name}`: thumbnail management
  for a hidden artifact is harmless (the thumb is never served publicly); left
  ungated for simplicity.

### 3.5 Operator discoverability

- `GET /api/artifacts?include_hidden=true` (and `GET /search?...`): when the
  request is authorized for write, set `query.IncludeHidden = true`; otherwise
  the flag is silently ignored. Hidden artifacts then appear in results and
  facets.
- `GET /api/artifact/{name}` with the write token returns the hidden artifact
  (with `"hidden": true` in the document).
- `SearchDocument` gains `Hidden bool json:"hidden"` so the operator can see the
  flag in list and detail JSON. Public listings never include hidden docs, so
  the field is never leaked to anonymous readers.

### 3.6 Transcript / highlight / session

`GET /transcript`, `/highlight`, `/session` are **conversation-level** (keyed by
the conversation UUID, shared by all of its artifacts) and are left ungated. They
do not reveal a specific hidden artifact; a conversation with one hidden and one
visible artifact still has an accessible transcript. Gating them on a single
artifact's `hidden` flag would be wrong.

## 4. Decision records

### DR-1: keep hidden entries in the index vs. drop them

- **Context:** the index is rebuilt at startup (and on `--watch`, which prod
  does not use). Hot read paths (`handleThumb`) must not rescan per request.
- **Options:** (A) index drops hidden entries entirely; (B) index keeps them,
  public methods filter.
- **Decision:** **B**. `hashByName` and `isHidden` then answer for hidden
  artifacts without a rescan; `artifactList`/`search` filter. Choosing (A) would
  force a rescan on every thumb request to detect hidden.
- **Consequences:** `ix.entries` carries hidden artifacts (small overhead); the
  filtering discipline is concentrated in `artifactList`/`matches`.

### DR-2: gate the render routes vs. gate only the index

- **Context:** the operator's goal is to make a specific direct URL
  (`/artifact/{name}`) stop serving, not just drop it from listings.
- **Options:** (A) hide only from listing (direct URL still renders); (B) also
  404 the per-request render routes.
- **Decision:** **B**. A hidden artifact is fully removed from public serving;
  the write API is the only path that can still see/manage it.
- **Consequences:** `findPublicArtifact` + the `handleThumb`/`handleArtifactJSON`
  token exceptions. An operator who wants to view a hidden artifact's render
  un-hides it first.

### DR-3: `include_hidden` gated by write token, silently ignored otherwise

- **Context:** hidden artifacts must be discoverable by the operator but not by
  anonymous readers.
- **Decision:** the flag is honored only when `authorize(r, actionWrite)` passes;
  otherwise it is ignored (no error, no leak). Mirrors how writes are gated.

## 5. Phased implementation

1. **Data model:** `Hidden` on `ArtifactManifest` + `Artifact`; `applyManifest`
   copies it. Unit: `manifest_test.go`, `scanner` behavior.
2. **Index:** keep-all + filter in `artifactList`/`matches`; add `isHidden`;
   `searchQuery.IncludeHidden`. Unit: `index_test.go`.
3. **API + routes:** `manifestPatch.Hidden`; `findPublicArtifact` + route
   switches; `handleThumb`/`handleArtifactJSON` token exceptions;
   `include_hidden` on search; `SearchDocument.Hidden`. Unit: `artifactapi_test.go`.
4. **Tests:** hide via push + via PATCH; assert 404 on every render route;
   un-hide via PATCH; `include_hidden` requires token; detail visible with token.
5. **Build + deploy:** `go generate ./pkg/server` (no JSX change, but keep the
   embed step honest), `go test ./...`, build image, bump tag in
   `2026-03-27--hetzner-k3s/gitops/kustomize/artifacts/deployment.yaml`, let Argo
   auto-sync.

## 6. Testing and validation

- `go test ./...` green.
- Local smoke with `devctl up`: push an artifact, PATCH `{"hidden":true}`,
  confirm `/`, `/search`, `/api/artifacts`, `/search-index.json` exclude it and
  `/artifact/{name}`, `/view/{name}`, `/raw/{name}`, `/api/source/{name}`,
  `/thumb/{name}` return 404; confirm `?include_hidden=true` (with token) lists
  it and `GET /api/artifact/{name}` (with token) returns `hidden:true`; PATCH
  `{"hidden":false}` and confirm it reappears.
- After deploy: reproduce against `https://artifacts.yolo.scapegoat.dev` for the
  real `foo-schedule` artifact.

## 7. Risks and open questions

- **Stale index in prod:** prod runs without `--watch`, so the index is rebuilt
  only at startup and after a manifest write (the write handlers call
  `s.index.rebuild()` before responding). Hiding via PATCH therefore takes
  effect immediately for the responding request; a direct hit on a render route
  uses `findPublicArtifact` (a fresh scan), so it 404s immediately too. No restart
  needed to hide. (Restart is only needed if the corpus is mutated out-of-band,
  which the API never does.)
- **Backups:** a hidden artifact stays on the corpus PVC and in daily S3
  backups. Hiding is a presentation flag, not deletion. If physical removal is
  later desired, that remains an `kubectl exec rm` + prune-backups operation.
- **`SearchDocument.Hidden` leak:** public listings use `artifactList()` which
  filters hidden, so the field is never serialized to anonymous readers. The
  detail route gates on the token. Verified by tests.

## 8. Key files

- `pkg/artifacts/manifest.go` — `Hidden` field.
- `pkg/artifacts/scanner.go` — `Artifact.Hidden`, `applyManifest`.
- `pkg/server/index.go` — filtering, `isHidden`, `IncludeHidden`.
- `pkg/server/artifactapi.go` — `findPublicArtifact`, `ErrArtifactHidden`,
  `manifestPatch.Hidden`, `handleManifestPatch`, route switches.
- `pkg/server/server.go` — render-route switches, `handleThumb`, `handleSearch`
  `include_hidden`, `SearchDocument`/`buildSearchDocument` (in `search.go`).
- `2026-03-27--hetzner-k3s/gitops/kustomize/artifacts/deployment.yaml` — image tag
  bump on deploy.
