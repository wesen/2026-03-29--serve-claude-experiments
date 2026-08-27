---
Title: "Hiding and Un-hiding Artifacts — Operator Runbook"
Slug: "hiding-artifacts"
Short: "Remove an artifact from the public site (and restore it) using the hide/unhide verbs and the include_hidden list flag."
Topics:
- artifacts
- api
- cli
- auth
- operations
Commands:
- artifact
- serve
Flags:
- token
- name
- include_hidden
IsTopLevel: true
IsTemplate: false
ShowPerDefault: true
SectionType: Tutorial
---

A `serve-artifacts` site serves every artifact in its corpus to anyone who
knows the URL. Sometimes an artifact should stop being public — a draft that
was published by mistake, a demo that is no longer representative, a file that
leaks something it should not — without being deleted from the volume and
without requiring shell access to the cluster. The `hidden` manifest flag does
this. It is a per-artifact boolean stored in the manifest sidecar, set and
cleared through the write API, and enforced by the server across the index,
search, and every direct render route.

This page is the operator runbook for the flag: how to hide an artifact, how to
see which artifacts are hidden, how to inspect one, and how to restore it. It
assumes the server has its write token configured (the production deployment
injects it from Vault) and that you have the token.

## What hiding does and does not do

Hiding is a presentation flag, not deletion. The distinction matters and is
worth stating up front.

Hiding removes the artifact from the public site. After a hide, the artifact
does not appear in the gallery index, in search results, in any facet count, in
the `search-index.json` bundle, or on the detail page. The direct render URLs
return `404`: `/artifact/{name}`, `/view/{name}`, `/raw/{name}`, `/jsx/{name}`,
`/compiled/{name}`, `/api/source/{name}`, and `/thumb/{name}`. An anonymous
reader cannot distinguish a hidden artifact from one that never existed; both
return the same JSON `404` error shape.

Hiding does not delete the file. The artifact source and its manifest sidecar
stay on the corpus volume. The daily backup CronJob snapshots them, so a
restore preserves the hidden state. Hiding is fully reversible through the API,
which is the point: an artifact can be hidden and later un-hidden with the same
credential, no `kubectl`, and no image rebuild.

Hiding does not hide the conversation. The transcript, source highlight, and
session-zip routes are keyed by the conversation UUID, which is shared by every
artifact in the conversation. A conversation with one hidden and one visible
artifact still has an accessible transcript. Hiding is per-artifact.

## Prerequisites

You need the write token. In production it lives in the `serve-artifacts-runtime`
Kubernetes Secret (rendered from Vault). Read it once into an environment
variable and export the server URL so every verb picks them up:

```bash
export KUBECONFIG=$PWD/.cache/kubeconfig-tailnet.yaml   # Tailscale path; public 6443 is blocked
export SERVE_ARTIFACTS_API=https://artifacts.yolo.scapegoat.dev
export SERVE_ARTIFACTS_TOKEN=$(kubectl -n artifacts get secret serve-artifacts-runtime \
  -o jsonpath='{.data.write-token}' | base64 -d)
```

The `hide`, `unhide`, and `set-meta` verbs send the token as an
`Authorization: Bearer` header. If the server has a token configured and you do
not present a matching one, the write is rejected with `403`. Reads (`list`,
`get`, `source`) stay open with or without a token.

## Hide an artifact

```bash
serve-artifacts artifact hide --name <uuid>/artifacts/<name>
```

`hide` sends `PATCH /api/manifest/{name}` with `{"hidden":true}`. It is a merge,
so the rest of the manifest (title, description, tags, links, imports) is
preserved. The server writes the manifest sidecar atomically, rebuilds its
in-memory index, and returns the applied artifact view, which includes
`hidden:true`. The hide takes effect immediately — the index is already rebuilt
when the response is written, and the render routes re-scan on each request —
so no pod restart is needed.

The artifact's name is its stable key: the slash path relative to the serve
root without the file extension, for example
`49c42982-1e48-43bc-ba8d-39a42a107a54/artifacts/foo-schedule`. Nested names are
per-segment URL-escaped by the CLI, so a name containing a space is handled
correctly.

## See which artifacts are hidden

Hidden artifacts are excluded from the public list. To see them, pass the
`include_hidden` query flag — but only a request that presents the write token
gets hidden artifacts back. An anonymous request with `include_hidden=true` is
silently ignored and returns the same public list as without the flag.

Because the CLI's `list` verb does not yet expose `include_hidden` as a flag,
use `list` with a raw query, or call the API directly:

```bash
# Direct API call with the token (the supported operator path).
curl -H "Authorization: Bearer $SERVE_ARTIFACTS_TOKEN" \
  "$SERVE_ARTIFACTS_API/api/artifacts?include_hidden=true&limit=5000" \
  | jq '.results[] | select(.hidden==true) | {name, title, hidden}'
```

Each result now carries a `hidden` field, so filtering on `hidden==true` lists
only the hidden artifacts. The total count of hidden artifacts is the
difference between the public total and the `include_hidden=true` total:

```bash
public=$(curl -s "$SERVE_ARTIFACTS_API/api/artifacts?limit=1" | jq '.total')
all=$(curl -s -H "Authorization: Bearer $SERVE_ARTIFACTS_TOKEN" \
  "$SERVE_ARTIFACTS_API/api/artifacts?include_hidden=true&limit=1" | jq '.total')
echo "hidden: $((all - public))"
```

## Inspect one hidden artifact

The detail route returns a hidden artifact only to a request that presents the
write token; an anonymous request gets `404`. With the token:

```bash
serve-artifacts artifact get --name <uuid>/artifacts/<name>
# or, for the raw JSON including the hidden flag:
curl -H "Authorization: Bearer $SERVE_ARTIFACTS_TOKEN" \
  "$SERVE_ARTIFACTS_API/api/artifact/<uuid>/artifacts/<name>" | jq '.artifact.hidden'
```

The `hidden:true` field in the response is the confirmation that the artifact
is hidden. `artifact source --name <name>` still works for an operator with the
token if you need to read the source of a hidden artifact; it is a read route,
but the server gates hidden artifacts there too, so present the token.

## Restore an artifact

```bash
serve-artifacts artifact unhide --name <uuid>/artifacts/<name>
```

`unhide` sends the same `PATCH /api/manifest/{name}` with `{"hidden":false}`,
again as a merge. The artifact reappears in the public list and its render URLs
serve again, immediately, with no restart.

## What to check after a hide

| Check | Command | Expected result |
|-------|---------|------------------|
| Direct URL is gone | `curl -s -o /dev/null -w '%{http_code}\n' "$SERVE_ARTIFACTS_API/artifact/<name>"` | `404` |
| Public list excludes it | `curl -s "$SERVE_ARTIFACTS_API/api/artifacts?limit=5000" \| jq '.results[] \| select(.name=="<name>")'` | empty |
| Flag ignored without token | `curl -s "$SERVE_ARTIFACTS_API/api/artifacts?include_hidden=true&limit=5000" \| jq '.results[] \| select(.name=="<name>")'` | empty |
| Flag honored with token | `curl -s -H "Authorization: Bearer $SERVE_ARTIFACTS_TOKEN" "$SERVE_ARTIFACTS_API/api/artifacts?include_hidden=true&limit=5000" \| jq '.results[] \| select(.name=="<name>") \| .hidden'` | `true` |
| Detail with token | `curl -s -H "Authorization: Bearer $SERVE_ARTIFACTS_TOKEN" "$SERVE_ARTIFACTS_API/api/artifact/<name>" \| jq '.artifact.hidden'` | `true` |
| Gallery total dropped | `curl -s "$SERVE_ARTIFACTS_API/api/artifacts?limit=1" \| jq '.total'` | one less than before |

## Troubleshooting

| Problem | Cause | Solution |
|---------|-------|----------|
| `403` from hide/unhide | The server has a write token but you did not present a matching one. | Set `SERVE_ARTIFACTS_TOKEN` or pass `--token` to the token from the `serve-artifacts-runtime` Secret. |
| `404` from hide/unhide | The artifact name does not exist (typo, wrong UUID, or the artifact was never pushed). | Confirm the name with `artifact list` (or `include_hidden=true` with the token if it is already hidden). |
| `404` from `artifact get` on a hidden artifact without `--token` | Hidden artifacts are hidden from the anonymous detail route. | Present the token; the operator exception lets a token-bearing request inspect a hidden artifact. |
| `include_hidden=true` returns no hidden artifacts | The flag is ignored without a matching token. | Present the token in the `Authorization: Bearer` header. |
| Hidden artifact still visible after a direct filesystem write to the PVC | Production runs without `--watch`; an out-of-band write does not rebuild the index. | Hide/un-hide through the API (which rebuilds the index), or restart the pod so it scans on startup. API-driven hides never have this problem. |
| Hidden artifact reappears after a restore | The hidden flag is persisted in the manifest sidecar, which the backup includes. | A restore preserves the hidden state, so this should not happen. If it does, the backup predates the hide; re-apply the hide. |

## How the enforcement works

The flag is enforced through a deliberate split, so that hiding is reversible
and never leaks to anonymous readers. The scan returns all artifacts (so the
write API can find a hidden one to un-hide it); the in-memory index keeps all
entries but its public-facing methods filter hidden ones out; the public render
routes resolve through a `findPublicArtifact` helper that returns a sentinel
"artifact is hidden" error mapped to `404`; and the operator-only `include_hidden`
list flag and the detail-route exception are gated on a presented, matching write
token. The gate is `hasWriteToken`, not the broader `authorize` access check,
because `authorize` passes for everyone when no token is configured — so the
operator exception never fires in open-writes mode, and hidden is enforced
uniformly in both production and local development.

The load-bearing rule for anyone extending the server: any new read route that
serves artifact content must resolve through `findPublicArtifact` (or check
`index.isHidden` first); any new write route must keep using `scanner.FindByName`
directly, so a hidden artifact stays manageable.

## See Also

- `artifact-api-cli` — the connection model, the read-versus-write distinction,
  and the `list`, `get`, `source`, `set-meta`, and `push` verbs that this page
  builds on.
- `adding-artifacts` — the file conventions and the manifest sidecar that the
  `hidden` flag lives in.
- Run `serve-artifacts artifact --help` for the full verb and flag list, and
  `serve-artifacts artifact hide --help` / `serve-artifacts artifact unhide --help`
  for the per-verb details.
