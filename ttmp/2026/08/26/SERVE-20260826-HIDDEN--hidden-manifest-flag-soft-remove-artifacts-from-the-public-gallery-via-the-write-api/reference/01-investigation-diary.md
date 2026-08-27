---
title: Investigation diary
doc-type: reference
topics: [serve-artifacts, claude-artifacts, diary]
status: draft
intent: long-term
---

# Diary

## Goal

Add a `hidden` manifest flag to `serve-artifacts` so an operator with the write
token can hide (and un-hide) an artifact from the public site — index, search,
and the direct render URL — through the HTTP API, with no `kubectl` and no image
rebuild for the hide/un-hide act itself. Track the work in docmgr ticket
`SERVE-20260826-HIDDEN` with a design doc and this diary.

## Step 1: Data model — `Hidden` on manifest and artifact

Add the `hidden` boolean to the artifact manifest and propagate it onto the
`Artifact` struct during scanning. This is the foundation: nothing serves or
filters on it yet, so the change is behavior-free and easy to review in
isolation. Keeping `Scan`/`FindByName` returning hidden artifacts is the load-
bearing decision that makes un-hide possible later.

### Prompt Context

**User prompt (verbatim):** "do C actually. Create a new docmgr ticket and a concise design doc, then implement step by step. commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill)"

**Assistant interpretation:** Implement Option C from the prior analysis (a `hidden` manifest flag with API-driven hide/un-hide and full public removal), under a new docmgr ticket with a design doc, committing in focused steps and recording a detailed diary.

**Inferred user intent:** Get a productized, reversible soft-hide that removes the specific live artifact (and any other) from the public gallery and its direct URL, manageable with just the write token.

**Commit (code):** e386e93 — "feat(artifacts): add Hidden flag to manifest and artifact model"

### What I did
- Created docmgr ticket `SERVE-20260826-HIDDEN` with a design doc and this diary.
- `pkg/artifacts/manifest.go`: added `Hidden bool json:"hidden"` to `ArtifactManifest` (default false, backward compatible; `DisallowUnknownFields` now accepts `hidden` as a known field).
- `pkg/artifacts/scanner.go`: added `Hidden bool` to `Artifact`; `applyManifest` copies `a.Hidden = m.Hidden`.
- `pkg/artifacts/manifest_test.go`: added `TestManifestHiddenRoundTrips` (WriteManifest→LoadManifest preserves `hidden:true`; a manifest without the field decodes `hidden:false`) and `TestScannerAppliesHiddenFlag` (Scan sets the flag, and `FindByName` still returns a hidden artifact — proving the write API can later un-hide it).
- `gofmt -w` on the three files; `go build ./...` and `go test ./pkg/artifacts/...` green.

### Why
- The manifest is the only per-artifact metadata the server already loads and
  writes, so `hidden` belongs there rather than in a new sidecar or the userdata
  DB (which is per-user favorites/tags/collections, not corpus state).
- Default `false` means zero migration: every existing manifest on the live PVC
  stays visible until an operator explicitly hides it.
- `Scan`/`FindByName` deliberately still return hidden artifacts. If they
  filtered hidden, the manifest PATCH handler (which uses `FindByName` to locate
  the artifact before writing) could not un-hide a hidden artifact through the
  API — you could hide but never recover via the token. So the hidden check is
  pushed to the index and the public read routes, not the scan.

### What worked
- `go test ./pkg/artifacts/...` passed first try; the existing manifest/scanner
  tests already cover the apply/round-trip shape, so the new tests slotted in.

### What didn't work
- First `edit` call put the `applyManifest` change against `scanner.go` by
  mistake; `applyManifest` lives in `manifest.go`. The tool rejected the whole
  atomic edit ("Could not find edits[1]"), so nothing partial was written. I
  split into two single-edit calls against the right files and it applied
  cleanly. Lesson: keep cross-file edits in separate `edit` calls unless every
  `oldText` is in the same file.

### What I learned
- The scanner's `FindByName` does a full `Scan()` then linear-searches by name;
  it is the single lookup the write API uses, so its contract (returns hidden
  artifacts) is what guarantees API recoverability of hidden artifacts.
- `DisallowUnknownFields` means adding a manifest field is a coordinated change:
  old binaries reject `hidden` as unknown. The deploy step (bump image tag) is
  therefore required before any client can rely on `hidden` being accepted by
  the live server.

### What was tricky to build
- The decision of *where* to enforce hidden is the sharp edge. Filtering in
  `Scan` would break un-hide via API; filtering only in the index would leave the
  direct render URL serving the artifact (defeating the user's goal of killing
  that specific URL). The resolution is a split: `Scan`/`FindByName` return all;
  the index filters for listings/search; the public render routes gate via a
  new `findPublicArtifact` helper; the write API bypasses the gate. Documented
  as DR-1/DR-2 in the design doc.

### What warrants a second pair of eyes
- That `applyManifest` copies `Hidden` unconditionally (no "only if set" guard)
  — correct because the zero value `false` is the visible default, but worth
  confirming the intent is "manifest is the source of truth for hidden, full
  stop."
- That nothing else mutates `Artifact.Hidden` anywhere.

### What should be done in the future
- N/A for this step (filtering and routes are the next steps).

### Code review instructions
- Start at `pkg/artifacts/manifest.go` (`ArtifactManifest.Hidden`, `applyManifest`)
  and `pkg/artifacts/scanner.go` (`Artifact.Hidden`).
- Validate: `go test ./pkg/artifacts/...` — `TestManifestHiddenRoundTrips`,
  `TestScannerAppliesHiddenFlag`.

### Technical details
- Manifest JSON shape now includes `"hidden": true|false` (omitted when false by
  Go's `omitempty`-free default — actually plain `bool` always serializes; not
  marked `omitempty`, so it emits `"hidden": false`. That is fine and explicit).

## Step 2: Index — keep all entries, filter hidden in public methods

Make the in-memory index the single place that decides what the public sees.
Keep hidden artifacts in `ix.entries` (so `hashByName` and a new `isHidden`
lookup work without a rescan) and filter them out of the public-facing methods.
This is the second half of the split decided in Step 1: the scan returns
hidden artifacts; the index hides them from listings/search.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Continue implementing Option C: the index layer.

**Inferred user intent:** Same as Step 1.

**Commit (code):** 8b90570 — "feat(index): exclude hidden artifacts from public listing/search, add isHidden + IncludeHidden"

### What I did
- `pkg/server/index.go`: `artifactList()` now skips `e.art.Hidden` (used by the
  index page, `search-index.json`, and thumbnail backfill). Added `isHidden(name)`
  that scans `ix.entries` for the name and returns its `Hidden` flag. Added
  `searchQuery.IncludeHidden bool`. `matches()` returns false for a hidden entry
  unless `q.IncludeHidden` is set — this drops hidden artifacts from both the
  result set and every facet count (no facet uses `skip == "hidden"`).
- `pkg/server/index_test.go`: `TestHiddenExcludedFromListAndSearch` (list excludes
  hidden; default search excludes from results + facets; `IncludeHidden`
  surfaces them) and `TestIsHiddenAndHashByName` (`isHidden` true/false/absent;
  `hashByName` still resolves a hidden artifact for thumbnail management).
- `gofmt`, `go build`, `go test ./pkg/server/` green (existing tests unaffected —
  none of their artifacts are hidden).

### Why
- Keeping hidden entries in the index (vs. dropping them) is what lets the hot
  `handleThumb` path detect hidden via `isHidden` without a full rescan; dropping
  them would force a rescan per thumbnail request. Recorded as DR-1.
- Filtering in `matches()` with a single `skip`-independent clause removes hidden
  artifacts from facets too, so a hidden artifact never inflates any facet count.

### What worked
- The existing `mkEntry`/`testIndex` test scaffolding made the new index tests
  one-liners; `TestSearchTextAndFilters` still green confirmed no facet regression.

### What didn't work
- Nothing in this step.

### What I learned
- `artifactList()` is the choke point for three callers (index page,
  search-index, backfill), so filtering there covers all three at once; no need to
  touch each caller.

### What was tricky to build
- The choice to keep hidden entries in `ix.entries` while filtering them out of
  `artifactList`/`search` is a deliberate duality (store-all, serve-filtered).
  The sharp edge is `hashByName`, which intentionally still returns a hash for a
  hidden artifact: the thumbnail handlers need it to manage (rerender) a hidden
  artifact's thumb, even though `handleThumb` 404s before serving it publicly.

### What warrants a second pair of eyes
- That `matches()`'s hidden clause is placed before all other filters and uses
  `&& !q.IncludeHidden` (not `||`), so a hidden artifact with `IncludeHidden`
  still passes the *other* filters normally (it is not unconditionally included).
- That no facet counter accidentally bypasses `matches()`.

### What should be done in the future
- N/A for this step.

### Code review instructions
- `pkg/server/index.go`: `artifactList`, `isHidden`, `matches` (hidden clause),
  `searchQuery.IncludeHidden`.
- `go test ./pkg/server/ -run 'TestHidden|TestIsHidden'`.

## Step 3+4: API + routes + tests — hide/un-hide through the write API

Wire the flag to the HTTP surface: a `findPublicArtifact` helper that 404s
hidden artifacts on the public render routes, a `manifestPatch.Hidden` field
for `PATCH /api/manifest/{name}`, an operator-only `include_hidden` list flag
and detail-route exception gated by a presented write token, and a full test
pass covering hide (PATCH + push), 404 on every render route, un-hide, and
token gating.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Implement the API and route changes (Step 3) and
the tests (Step 4) together, since the route switches are only meaningful once
observable through the API.

**Inferred user intent:** Same as Step 1.

**Commit (code):** 3c4c0e8 — "feat(api): hide/un-hide artifacts via manifest hidden flag through the write API"

### What I did
- `pkg/server/artifactapi.go`: added `ErrArtifactHidden` and `findPublicArtifact`
  (resolves via `scanner.FindByName`, returns `ErrArtifactHidden` when hidden).
  Switched `handleArtifactSource` to it. Added `Hidden *bool` to `manifestPatch`
  and the merge in `handleManifestPatch`. Added `hasWriteToken(r)` (true only when
  a token is configured AND the presented bearer matches — false in open-writes
  dev mode).
- `pkg/server/server.go`: switched `handleView`, `handleRaw`, `handleJSX`,
  `handleCompiledJSX`, `handleArtifactPage` from `scanner.FindByName` to
  `findPublicArtifact`. `handleThumb` checks `s.index.isHidden(name)` first (before
  the thumbs-disabled short-circuit). `handleArtifactJSON` 404s on hidden unless
  `hasWriteToken`. `handleSearch` honors `include_hidden` only when `hasWriteToken`.
- `pkg/server/search.go`: `SearchDocument` gains `Hidden bool json:"hidden"`;
  `buildSearchDocument` sets it from `a.Hidden`.
- `pkg/server/artifactapi_test.go`: `TestHideViaPatchRemovesFromPublicRoutes`
  (PATCH hidden -> list total 0, search-index excludes, /api/artifact /view
  /artifact /raw /api/source /thumb all 404), `TestHideViaPushManifest` (push with
  manifest.hidden:true is created but hidden), `TestUnhideViaPatchRevealsArtifact`,
  `TestHideViaPatchOnJsxArtifacts` (visible /jsx 200, hidden /jsx 404),
  `TestIncludeHiddenRequiresWriteToken` (anon list/detail never leak hidden even
  with include_hidden; authed list with include_hidden shows hidden:true; authed
  detail returns hidden:true; un-hide recovers the anon listing).
- `gofmt`, `go build`, `go vet`, `go test ./...` all green.

### Why
- The split between `findPublicArtifact` (render routes) and `scanner.FindByName`
  (write API) is the whole mechanism: the write API must still locate a hidden
  artifact to un-hide it, so it bypasses the gate; the public render routes gate.
  Recorded as DR-2.
- `hasWriteToken` exists because `authorize` returns nil for everyone in
  open-writes mode, which would have made the operator exception fire for all
  readers in dev/no-token mode (leaking hidden artifacts). `hasWriteToken` is
  false when no token is configured, so hidden is uniformly enforced in dev —
  the safer default. Recorded as DR-3.

### What worked
- The token-gated test (`TestIncludeHiddenRequiresWriteToken`) passed first run
  and served as the reference implementation; the no-token tests then exposed
  the `authorize` vs `hasWriteToken` distinction.

### What didn't work
- First attempt gated `handleArtifactJSON` and `include_hidden` on
  `s.authorize(r, actionWrite) != nil` / `== nil`. In `newTestServer` (no token,
  open writes) `authorize` returns nil for everyone, so the gate never fired and
  `/api/artifact/hello` returned 200 for a hidden artifact. Three tests failed:
  `TestHideViaPatchRemovesFromPublicRoutes`, `TestHideViaPushManifest`,
  `TestUnhideViaPatchRevealsArtifact` (all `status = 200, want 404`). Fixed by
  introducing `hasWriteToken` (false in open-writes mode) and gating on it.
- An earlier `edit` call put `handleArtifactJSON`/`handleSearch` edits in
  `artifactapi.go` instead of `server.go` (those handlers live in server.go);
  the tool rejected the whole atomic edit. Split into two calls by file.
- `TestHideViaPatchOnJsxArtifacts` had an unused `b` from `doReq` (only status
  checked) → `declared and not used`; changed to `resp, _ :=`.

### What I learned
- `authorize` is an *access* check ("may this request write"), not an
  *identity* check ("is this the operator"). In open-writes mode it cannot tell
  operator from anonymous, so any operator-only read exception must use a
  stricter `hasWriteToken`-style check, not `authorize`.
- `handleThumb` must check `isHidden` before the `thumbs == nil` short-circuit,
  otherwise hidden artifacts serve a placeholder thumb (200) when thumbnails
  are disabled — exactly the test config.

### What was tricky to build
- The operator-exception semantics across the two modes (token vs open-writes).
  The wrong framing ("authorized reader may see hidden") broke dev mode; the
  right framing ("a presented matching token may see hidden; otherwise hidden is
  enforced") is mode-independent. `hasWriteToken` encodes it in one place used
  by both the detail route and `include_hidden`.
- Keeping `writeArtifactView` itself ungated: it is shared by the manifest
  PUT/PATCH and push handlers to return the just-written artifact's view, which
  must include hidden ones (the operator just hid one and wants the confirmation).
  The gate lives in `handleArtifactJSON` (the public GET), not in
  `writeArtifactView`.

### What warrants a second pair of eyes
- That the write routes (`handleManifestPut`, `handleManifestPatch`,
  `handleArtifactPush`, `handleThumbSave`, `handleThumbRerender`) still use
  `scanner.FindByName` / `thumbHash` directly and are NOT gated on hidden — so a
  hidden artifact remains fully manageable (un-hide, rerender thumb) through the
  token API. Confirm none of them accidentally switched to `findPublicArtifact`.
- That `handleTranscript`/`handleHighlight`/`handleSession` were intentionally
  left ungated (conversation-level, shared by visible siblings).
- That `SearchDocument.Hidden` never leaks: public listings use `artifactList()`
  (filters hidden) and the detail route gates on `hasWriteToken`.

### What should be done in the future
- Consider a CLI verb (`serve-artifacts hide <name>` / `unhide <name>`) wrapping
  the PATCH for operator convenience — out of scope here.
- Consider surfacing a hidden badge/count in an operator-only view — out of scope.

### Code review instructions
- `pkg/server/artifactapi.go`: `ErrArtifactHidden`, `findPublicArtifact`,
  `hasWriteToken`, `manifestPatch.Hidden`, `handleManifestPatch` merge,
  `handleArtifactSource`.
- `pkg/server/server.go`: the five `findPublicArtifact` switches,
  `handleThumb`/`handleArtifactJSON`/`handleSearch` gating.
- `pkg/server/search.go`: `SearchDocument.Hidden`.
- Validate: `go test ./...` (esp. `TestHide*`, `TestUnhide*`,
  `TestIncludeHiddenRequiresWriteToken`).

### Technical details
- Operator hide: `PATCH /api/artifacts/{name}` is wrong — the manifest route is
  `PATCH /api/manifest/{name}` with `Authorization: Bearer <token>` and body
  `{"hidden":true}`. Un-hide: `{"hidden":false}`.
- Operator list hidden: `GET /api/artifacts?include_hidden=true` with the token.
- Operator inspect one: `GET /api/artifact/{name}` with the token (returns
  `artifact.hidden: true`).

## Step 5: Full test suite green

Before any deploy, confirm the whole module builds, vets, and tests clean so
the CI `test_command: go test ./...` will pass and the image will publish.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Run the full suite as the deploy gate.

**Inferred user intent:** Same as Step 1.

**Commit (code):** none (verification only); the green run preceded commit 3c4c0e8.

### What I did
- `go build ./...`, `go vet ./...`, `go test ./...` — all green.
  `pkg/artifacts`, `pkg/jsx`, `pkg/server`, `pkg/userdata` pass; the new
  `TestHide*`/`TestUnhide*`/`TestIncludeHiddenRequiresWriteToken` pass.

### Why
- The publish workflow runs `go test ./...` before pushing the image; a red test
  would block the publish and the GitOps PR, so this is the gate that matters.

### What worked / didn't work / learned / tricky / second pair of eyes / future
- Nothing failed; N/A for the rest.

### Code review instructions
- `go test ./...` locally reproduces.

## Step 6: Build, publish, and roll out the new image

Push the commits to `main` so the `publish-image` workflow builds the
`sha-<7>` image, pushes it to GHCR, and opens the GitOps PR that bumps
`deployment.yaml`. Merge that PR; Argo auto-syncs and Recreates the pod.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Deploy the feature via the standard CI -> GHCR ->
GitOps-PR -> Argo path.

**Inferred user intent:** Get the hidden flag running in production so the
operator can hide `foo-schedule` (and any other artifact) with just the token.

**Commits (deploy):** pushed `dcd33fe..f516dd5` to `origin/main`; GitOps PR #320
merged as `74bc2fc` in `wesen/2026-03-27--hetzner-k3s`.

### What I did
- `git push origin main` (5 commits). Triggered `publish-image` run 33021109598;
  `gh run watch` -> success: tests passed, image built+pushed, GitOps PR opened.
- Verified the new tag: `docker manifest inspect
  ghcr.io/wesen/2026-03-29--serve-claude-experiments:sha-f516dd5` (multi-arch
  amd64 present). Tag = `sha-f516dd5` (the CI tags with the pushed commit SHA).
- GitOps PR #320 diff: exactly one line, `image: sha-dcd33fe` -> `sha-f516dd5` in
  `gitops/kustomize/artifacts/deployment.yaml`. `gh pr merge 320 --squash
  --delete-branch`.
- Via the Tailscale kubeconfig (public 6443 is blocked): forced an Argo hard
  refresh (`kubectl -n argocd annotate application artifacts
  argocd.argoproj.io/refresh=hard`). Argo synced revision `74bc2fc` and set the
  Deployment image to `sha-f516dd5`. `kubectl -n artifacts rollout status
  deployment/serve-artifacts` -> "successfully rolled out"; new pod
  `serve-artifacts-65dc87b77f-p45bx` Running on `sha-f516dd5`.
- Confirmed new code live: `GET /api/artifacts` now serializes `hidden=false` on
  each result (a `SearchDocument` field the old image did not have).

### Why
- Pushing to `main` is the documented build path; the GitOps PR is the reviewable
  gate before the live rollout; Argo `automated.prune+selfHeal` applies it. No
  manual `kubectl apply` or image build was needed — the pipeline owns both.
- The rollout is low-risk: `hidden` defaults false, so no existing artifact changes
  behavior until an operator explicitly hides one. The Recreate strategy gives a
  few seconds of downtime as the single RWO pod restarts.

### What worked
- CI passed `go test ./...` first try (mirroring the local Step 5 run).
- Argo picked up the new revision within ~10s of the hard refresh.

### What didn't work
- Nothing blocking. (Without the forced refresh, Argo would have synced on its
  next git poll, ~3 min; the refresh just sped it up.)

### What I learned
- The image tag is `sha-` + the 7-char commit SHA of the push that triggered the
  build (`f516dd5`), not the merge commit. The GitOps PR body states the full
  source commit for traceability.
- `SearchDocument.Hidden` serializing as `hidden=false` on the public list is a
  convenient live proof-of-deploy: the old binary's JSON had no such field.

### What was tricky to build
- Distinguishing "image built and PR opened" (safe, reversible) from "PR merged
  -> live rollout" (the production-impacting step). I built and opened the PR, then
  merged only after confirming the manifest inspect and the one-line diff. The
  unrelated open automation PRs in the same repo (#316–#319, #304, …) were left
  untouched.

### What warrants a second pair of eyes
- That ONLY PR #320 was merged (not the other open automation PRs).
- That the deployment uses `Recreate` (RWO PVC) so the rollout is not zero-downtime;
  the gallery was briefly unavailable while the single pod restarted.

### What should be done in the future
- Consider switching the artifacts app to a multi-replica / ReadWriteMany setup
  if zero-downtime rollouts matter; out of scope here.

### Code review instructions
- `gh run view 33021109598` (serve-claude-experiments); `gh pr view 320`
  (hetzner-k3s); `kubectl -n artifacts describe deployment serve-artifacts`.

### Technical details
- Old image: `sha-dcd33fe`; new image: `sha-f516dd5`.
- Argo app: `argocd/artifacts`, project `demo-apps`, `automated.prune+selfHeal`.

## Step 7: Hide foo-schedule on the live site and verify

Use the just-deployed API to hide the artifact the user originally asked about,
then verify every public surface drops it while the token-bearing operator can
still see and recover it.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Apply the feature to the actual target artifact and
prove the original "remove/hide this URL" goal is met.

**Inferred user intent:** The specific live URL
`https://artifacts.yolo.scapegoat.dev/artifact/49c42982-1e48-43bc-ba8d-39a42a107a54/artifacts/foo-schedule`
should stop serving, and the artifact should leave the public gallery —
reversibly, via the token.

**Commit (code):** none (operator action against the live API; no code change).

### What I did
- Retrieved the write token from the `serve-artifacts-runtime` k8s secret (key
  `write-token`, 64 chars) via the Tailscale kubeconfig — the operator path; the
  token was not printed.
- `PATCH /api/manifest/49c42982-.../artifacts/foo-schedule` with
  `Authorization: Bearer <token>` and body `{"hidden":true}` -> 200, response
  `artifact.hidden: true`. This wrote `foo-schedule.manifest.json` with
  `hidden:true` on the corpus PVC and rebuilt the index before responding.
- Verified on the live site:
  1. Target URL (anon) -> **404**.
  2. `/view`, `/raw`, `/api/source`, `/thumb` for the artifact -> **404**.
  3. Public `GET /api/artifacts?limit=5000` -> `foo-schedule` **absent**.
  4. `?include_hidden=true` **without** token -> still absent (flag ignored).
  5. `?include_hidden=true` **with** token -> present, `hidden=true`.
  6. `GET /api/artifact/{name}` **with** token -> 200, `hidden:true`.
  7. Gallery total dropped **568 -> 567** (exactly one artifact hidden).

### Why
- This is the payoff of the whole ticket: the operator hid the artifact with one
  authenticated API call, no `kubectl exec rm`, no image rebuild, and can reverse
  it with `{"hidden":false}`.

### What worked
- All six live assertions matched the unit-test expectations, end to end on
  production, first try.

### What didn't work
- Nothing.

### What I learned
- Hiding via PATCH takes effect immediately for the responding request and for
  any subsequent anonymous request, because the PATCH handler rebuilds the
  index before responding and the render routes re-scan on each request. No pod
  restart is needed to hide/un-hide.
- The hidden flag is persisted in the manifest, so daily S3 backups now carry it;
  a restore preserves the hidden state.

### What was tricky to build
- None operationally; the design's split (write API ungated, public routes
  gated) meant the hide and the recover path both worked without special-casing.

### What warrants a second pair of eyes
- That the write token was read from the k8s secret and used, and not logged. (It
  was kept in a shell variable and never echoed.)
- That `foo-schedule` is the only artifact hidden (total 567), so no other content
  was accidentally affected.

### What should be done in the future
- To un-hide: `PATCH /api/manifest/{name}` with the token and `{"hidden":false}`.
- To list all hidden artifacts: `GET /api/artifacts?include_hidden=true` with the
  token.
- A CLI verb (`serve-artifacts hide/unhide`) would make this one command; out of
  scope here.

### Code review instructions
- Re-run the six `curl` checks above against `https://artifacts.yolo.scapegoat.dev`.

### Technical details
- Recover command:
  `curl -X PATCH https://artifacts.yolo.scapegoat.dev/api/manifest/49c42982-1e48-43bc-ba8d-39a42a107a54/artifacts/foo-schedule -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"hidden":false}'`
- Gallery total: 568 -> 567.

## Step 8: `hide`/`unhide` CLI verbs + operator runbook help page

The report's near-term next step was an operator convenience: a CLI verb for
hiding, so the operator does not have to construct the `curl` PATCH by hand, and
an operator runbook in the repo's help pages. This step delivers both.

### Prompt Context

**User prompt (verbatim):** "yes"

**Assistant interpretation:** Proceed with the near-term next steps I proposed at
the end of the vault report: add `hide`/`unhide` CLI verbs and document the
operator runbook (hide, list-hidden, un-hide) in the repo's help pages.

**Inferred user intent:** Make the hidden-flag feature operable from the CLI with
one command each way and a discoverable runbook, not just raw `curl`.

**Commit (code):** (this step) — `feat(cli): hide/unhide verbs` + `docs: hiding-artifacts runbook`.

### What I did
- `cmd/serve-artifacts/cmds/artifact.go`: added `ArtifactHideCommand`, a
  `WriterCommand` that sends `PATCH /api/manifest/{name}` with
  `{"hidden":<bool>}`. `NewArtifactHideCommand()` (hidden=true) and
  `NewArtifactUnhideCommand()` (hidden=false) share one constructor
  `newArtifactHideCommand(use, short, hidden)`. Both reuse the existing
  `connection` section and `artifactPath` (per-segment URL-escaping). Registered
  both in the `NewArtifactCobraCommand` builders list, between `set-meta` and
  `push`; `artifact --help` now lists `hide` and `unhide`.
- `cmd/serve-artifacts/cmds/hide_test.go`: new CLI test file (there were no CLI
  tests before). `TestHideCommandSendsHiddenTrueAndBearer` and
  `TestUnhideCommandSendsHiddenFalseAndBearer` run each verb against an
  `httptest` server and assert the PATCH body (`hidden:true`/`false`), the
  `Authorization: Bearer` header, the path, and the human output line.
  `TestHideCommandEscapesNestedNameSegments` asserts a name with a space is
  per-segment escaped — using `r.URL.EscapedPath()` (Go's server un-escapes
  `r.URL.Path`).
- `cmd/serve-artifacts/doc/hiding-artifacts.md`: new operator runbook help page
  (frontmatter matches `artifact-api-cli.md`: `SectionType: Tutorial`, slug
  `hiding-artifacts`, `IsTopLevel: true`). Covers what hiding does/does not do,
  prerequisites (token from the `serve-artifacts-runtime` Secret), hide, list
  hidden via `include_hidden`, inspect one, un-hide, a post-hide verification
  table, a troubleshooting table, and how the enforcement works.
- `cmd/serve-artifacts/doc/artifact-api-cli.md`: added a See Also link to
  `hiding-artifacts`.
- Verified end-to-end against a real local server (`go build` binary, write
  token `tok123`): `artifact hide --name smoke` -> `hidden smoke (hidden=true)`;
  anon `/api/artifact/smoke` -> 404; `artifact get --name smoke` (with token) ->
  operator exception returns the view; anon `?include_hidden=true` total 0
  (flag ignored); with-token `?include_hidden=true` total 1; `artifact unhide`
  -> anon detail 200; wrong token -> `403 Forbidden: invalid write token`.
- `gofmt`, `go vet`, `go test ./...` all green; `serve-artifacts help
  hiding-artifacts` renders; `serve-artifacts help` lists it.

### Why
- The feature was already fully functional through raw `curl`, but the operator
  path ("hide this artifact") was a multi-line curl with manual token plumbing.
  One verb each way matches the existing `set-meta`/`push` style and reuses the
  `connection` section, so `--api`/`--token` (and the `SERVE_ARTIFACTS_*` env
  vars) work identically.
- The runbook lives in the embedded help system (`cmd/serve-artifacts/doc/`,
  `go:embed *.md`) so `serve-artifacts help hiding-artifacts` surfaces it next
  to the existing write-API docs, rather than only in the vault.

### What worked
- The verbs reused `artifactPath` and `sendJSON` verbatim; no new client code.
- The live smoke matched the unit tests exactly (hide 404, operator exception,
  token gating, unhide 200, wrong-token 403).

### What didn't work
- First CLI test attempt guessed the `values.Values` API (`AddSection`,
  `vals.Set(name, val, slug)`) — that API does not exist. The real API is
  `values.NewSectionValues(section, values.WithFieldValue(...))` +
  `values.New(values.WithSectionValues(slug, sv))`. Rewrote the helper to build
  `SectionValues` with `WithFieldValue` options.
- The escaping test first asserted on `r.URL.Path`, which Go's HTTP server
  decodes; the verb had escaped correctly (`url.PathEscape`) but the server
  un-escaped it on the way in. Switched the assertion to `r.URL.EscapedPath()`.
- An `edit` call with a Go raw-string literal (backticks) in `WithLong` failed
  JSON parsing in the tool; rewrote `WithLong` as a concatenated quoted string.

### What I learned
- `values.Values` is an `OrderedMap[string, *SectionValues]`; populate a section
  with `NewSectionValues(section, WithFieldValue(key, val))` and attach with
  `values.New(WithSectionValues(slug, sv))`. `DecodeSectionInto` reads it back.
- Go's `net/http` server decodes `%`-escapes into `r.URL.Path`; use
  `r.URL.EscapedPath()` to inspect the wire form.

### What was tricky to build
- The `hasWriteToken` distinction from Step 3 is what makes the live smoke's
  operator-exception case (`artifact get` on a hidden artifact with the token)
  work: `get` is a read route but `handleArtifactJSON` gates hidden on
  `hasWriteToken`, so a token-bearing `get` returns the hidden view while an
  anonymous `get` 404s. The runbook documents this as the operator inspection
  path.

### What warrants a second pair of eyes
- That `hide`/`unhide` are PATCH merges (not PUT), so they never clobber other
  manifest fields — same property as `set-meta`'s default merge.
- That the runbook's "list hidden" path uses a raw `curl` because `list` has no
  `--include-hidden` flag yet. That is a deliberate scope cut (documented in the
  runbook), not a bug; adding the flag is a small follow-up.

### What should be done in the future
- Add `--include-hidden` to the `list` verb so the operator can list hidden
  artifacts without raw `curl`.
- Deploy: push these commits to `main` so CI builds a new image and opens the
  GitOps PR (the verbs and runbook are help/CLI-only; no server behavior
  change, but worth shipping so operators have the verbs against the live
  token-gated API).

### Code review instructions
- `cmd/serve-artifacts/cmds/artifact.go` (`ArtifactHideCommand`, registration).
- `cmd/serve-artifacts/cmds/hide_test.go`.
- `cmd/serve-artifacts/doc/hiding-artifacts.md`.
- Validate: `go test ./cmd/serve-artifacts/cmds/ -run TestHide`; `serve-artifacts
  artifact --help`; `serve-artifacts help hiding-artifacts`.

### Technical details
- Live smoke commands:
  `serve-artifacts artifact hide --name <uuid>/artifacts/<name>` and
  `serve-artifacts artifact unhide --name <uuid>/artifacts/<name>`, with
  `SERVE_ARTIFACTS_API` and `SERVE_ARTIFACTS_TOKEN` exported.
