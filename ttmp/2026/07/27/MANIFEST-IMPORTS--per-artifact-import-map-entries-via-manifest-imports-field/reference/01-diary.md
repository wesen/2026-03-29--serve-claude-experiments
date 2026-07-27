---
Title: Diary
Ticket: MANIFEST-IMPORTS
Status: active
Topics:
    - artifacts
    - react
    - diary
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://imports/pbui-gog-duckdb.manifest.json
      Note: first consumer of the imports field
    - Path: repo://imports/pbui-gog-duckdb.tsx
      Note: await import(@duckdb/duckdb-wasm) — the failing dynamic import
ExternalSources: []
Summary: Chronological implementation diary for per-artifact manifest imports.
LastUpdated: 2026-07-27T18:35:00Z
WhatFor: Record the step-by-step implementation of the manifest imports feature.
WhenToUse: Read before resuming MANIFEST-IMPORTS work.
---



# Diary

## Goal

Let an artifact declare extra import-map entries (e.g. `@duckdb/duckdb-wasm`)
in its manifest sidecar, so the server merges them into the JSX/TSX host page
for that artifact only — without editing the shared host template.

## Step 1: Diagnosis — why pbui-gog-duckdb shows "JavaScript fallback"

### Prompt Context

**User prompt (verbatim):** "Can you check why @imports/pbui-gog-duckdb.tsx doesn't seem to load duckdb and says 'javascript fallback' ?"

**Assistant interpretation:** Investigate why the DuckDB artifact degrades to its JS fallback instead of loading DuckDB-Wasm.

**Inferred user intent:** Get DuckDB-Wasm actually loading so the artifact uses its real query engine.

### What I did
- `grep -nE "duckdb|import.*from" imports/pbui-gog-duckdb.tsx` → found `const duckdb = await import("@duckdb/duckdb-wasm");` (line 512).
- Read the import map in `pkg/server/templates/jsx-host.html` → `@duckdb/duckdb-wasm` is NOT listed.
- Read the artifact's `initialize()` (lines 505-545): on import failure, `.catch` sets `this.status = "fallback"` (line 502), which renders the "JavaScript fallback" badge (lines 621-622).
- Started the server (`./serve-artifacts serve --port 8140 --no-thumbnails`) and loaded `/view/pbui-gog-duckdb` in Playwright.
- `playwright_browser_evaluate`: `import('@duckdb/duckdb-wasm')` → `TypeError: Failed to resolve module specifier '@duckdb/duckdb-wasm'`.

### What worked
- Reproduced the failure deterministically: the bare specifier is unresolvable because it's absent from the import map.

### What didn't work
- First Playwright navigate failed with "Browser is already in use" — had to `pkill` the stale chrome profile first.
- The dynamic-import error does NOT appear as a console error (it's caught by the artifact's own `.catch`), so `console_messages` showed only a favicon 404. Had to evaluate the import directly to see the real error.

### What I learned
- The "JavaScript fallback" badge is the artifact's graceful degradation, not a serve-artifacts bug. The artifact catches the failed `import()` and switches to a small in-JS evaluator.
- Blob-URL Web Workers (which DuckDB-Wasm spawns) do NOT inherit the page import map, but the artifact already bootstraps the worker with absolute jsDelivr URLs via `getJsDelivrBundles()`, so only the main module import needs resolving.

### What was tricky to build
- Distinguishing "the badge currently says DuckDB" (timing/state) from "the import actually resolves". The badge reflects current engine status; the failed import is silent. Proved the failure by calling `import()` directly in the page.

### What warrants a second pair of eyes
- That the worker bootstrap (`importScripts(<absolute jsDelivr URL>)`) is truly independent of the import map — confirmed by reading lines 514-530, but worth re-checking if a future DuckDB version changes the worker URL resolution.

### What should be done in the future
- N/A (diagnosis only).

### Code review instructions
- Load `/view/pbui-gog-duckdb`, open devtools console, run `import('@duckdb/duckdb-wasm')` — pre-fix it throws; post-fix it resolves.

### Technical details
- Root cause: missing import-map entry for `@duckdb/duckdb-wasm`.

## Step 2: Design decision — manifest `imports` field (Option 2/3)

### Prompt Context

**User prompt (verbatim):** "can the JS add that? or lazy load? otherwise everytemplate will have that, right? or have it in th emanifest?"

**Assistant interpretation:** Evaluate where the fix should live: artifact JS, shared template, or per-artifact manifest.

**Inferred user intent:** Avoid bloating the shared template with one-off dependencies; find the scalable place for per-artifact module dependencies.

### What I did
- Analyzed three options: (1a) artifact uses absolute esm.sh URL, (1b) runtime import-map injection, (2) manifest `imports` field merged per-artifact, (3) shared template.
- Recommended Option 1a as immediate fix and Option 2 as the scalable generalization.

### What worked
- The analysis correctly identified that Blob-URL workers don't inherit the import map but the artifact already handles that.

### What didn't work
- None.

### What I learned
- Import maps must be registered before the first module import, so runtime injection (1b) only works on the Babel fallback path, not the precompiled `type="module"` path — fragile.

### What warrants a second pair of eyes
- The choice to implement Option 2 (manifest) rather than Option 1a (artifact JS). Option 2 is more work but generalizes.

### What should be done in the future
- N/A.

### Code review instructions
- Read the option analysis in the conversation; decision records are in the design doc.

### Technical details
- Decision: implement Option 2 (manifest `imports` field).

## Step 3: Implement — manifest struct, validation, scanner field

### Prompt Context

**User prompt (verbatim):** "Open 2."

**Assistant interpretation:** Implement Option 2 — per-artifact manifest `imports` field merged into the import map.

**Inferred user intent:** Build the feature so the duckdb artifact loads DuckDB-Wasm.

### What I did
- `pkg/artifacts/manifest.go`: added `Imports map[string]string` to `ArtifactManifest`; added validation in `validateManifest` (keys must be bare non-empty specifiers without `:`; values must be http/https or relative, rejecting `file://` etc.); copied into `Artifact` in `applyManifest`.
- `pkg/artifacts/scanner.go`: added `Imports map[string]string` field to the `Artifact` struct.
- `gofmt -w`; `go build ./...` OK; `go test ./...` all green (existing tests unaffected — `DisallowUnknownFields` now accepts the new field).

### What worked
- Clean compile; no existing test breakage.

### What didn't work
- None.

### What I learned
- `dec.DisallowUnknownFields()` in `loadManifest` means the new field must be on the struct or manifests with `imports` would be rejected — adding the struct field is what makes it legal.

### What was tricky to build
- Validation: deciding that a key containing `:` indicates an absolute URL (rejected as a specifier) vs. a bare specifier. Used `strings.Contains(spec, ":")` and `url.Parse(target).IsAbs()` + scheme check.

### What warrants a second pair of eyes
- The validation allows relative-path values (e.g. `"./vendor/x.js"`) — confirm that's desired (it is, for self-hosted deps), and that the server would need to serve those paths (out of scope for this change).

### What should be done in the future
- Optionally serve relative import-map values from a vendored directory.

### Code review instructions
- `git diff pkg/artifacts/manifest.go pkg/artifacts/scanner.go`; `go test ./pkg/artifacts/ -v -run ManifestImports`.

### Technical details
- Files: `pkg/artifacts/manifest.go`, `pkg/artifacts/scanner.go`.

## Step 4: Wire into host page — template + handler

### What I did
- `pkg/server/templates/jsx-host.html`: changed the import map's closing so a `{{if .ExtraImports}},\n      {{.ExtraImports}}{{end}}` block splices the per-artifact entries after the shared ones (leading comma only when present).
- `pkg/server/server.go`: added `extraImportsJSON(imports)` helper that builds a JSON fragment (`"key": "value"` pairs, each key/value `json.Marshal`'d) and returns `""` when empty; passed it as `template.HTML` into the template map in `handleView`.
- `go build`; started server; `curl /view/pbui-gog-duckdb` → saw the entry but **HTML-escaped** (`&#34;@duckdb&#34;`).

### What worked
- The entry appeared only for the duckdb artifact (basketball had 0 matches).

### What didn't work
- `html/template` auto-escaped the interpolated `{{.ExtraImports}}`, turning `"` into `&#34;`, which breaks JSON parsing in the import map. The browser would fail to parse the import map.

### What I learned
- `html/template` escapes ALL interpolated string values, even inside `<script>` blocks, because it can't know the script's content type is JSON. Must opt out explicitly.

### What was tricky to build
- The escaping issue. Fix: wrap the fragment in `template.HTML(...)` so `html/template` treats it as already-safe. The fragment is safe because every key/value is `json.Marshal`'d.

### What warrants a second pair of eyes
- That `template.HTML` is acceptable here (the fragment is built from `json.Marshal`'d pairs, so no unescaped HTML can sneak in). If paranoid, reject specifiers/URLs containing `<`.

### What should be done in the future
- N/A.

### Code review instructions
- `curl /view/pbui-gog-duckdb | grep duckdb` → must show clean `"@duckdb/duckdb-wasm": "https://..."` (no `&#34;`).

### Technical details
- Fix: `template.HTML(extraImportsJSON(...))` in `handleView`.

## Step 5: Add duckdb manifest entry + tests

### What I did
- `imports/pbui-gog-duckdb.manifest.json`: added `"imports": {"@duckdb/duckdb-wasm": "https://esm.sh/@duckdb/duckdb-wasm@1.29.0?bundle"}`.
- `pkg/artifacts/manifest_test.go`: `TestManifestImportsValidatedAndApplied` (2 imports load, values correct); `TestManifestImportsRejectsBadEntries` (scheme-in-key, non-http value, blank value all rejected).
- `pkg/server/precompiled_test.go`: `TestHandleViewMergesManifestImportsIntoImportMap` (extra entry present & unescaped; plain artifact has none; shared entries intact).
- `go test ./... -count=1` all green; `go vet` clean.

### What worked
- All tests pass first try after the `template.HTML` fix.

### What didn't work
- None.

### What I learned
- The `?bundle` query param on esm.sh makes it serve a self-contained build (worker + module), which is what DuckDB-Wasm needs.

### What warrants a second pair of eyes
- The esm.sh URL/version pin (`@1.29.0?bundle`) — confirm it's the right version and that `?bundle` is the correct flag.

### What should be done in the future
- N/A.

### Code review instructions
- `go test ./pkg/artifacts/ ./pkg/server/ -v -run "ManifestImports"`.

### Technical details
- Tests: 2 in manifest_test.go, 1 (2 subtests) in precompiled_test.go.

## Step 6: End-to-end verify — DuckDB loads, badge flips

### What I did
- `devctl up` (port 8148) — server healthy.
- Playwright navigate to `/view/pbui-gog-duckdb`.
- `playwright_browser_evaluate`: `import('@duckdb/duckdb-wasm')` → `importOk: true`, keys include `AsyncDuckDB`, `ConsoleLogger`.
- Read DOM badges: `"DuckDB · 27.9 ms"` and `"READY"` — DuckDB-Wasm loaded and ran a cached query. No "JavaScript fallback".

### What worked
- The badge flipped from "JavaScript fallback" to "DuckDB · 27.9 ms" / "READY". Feature complete and verified live.

### What didn't work
- Backgrounding the server with `&`/`nohup`/`setsid` from the tool shell kept failing (process died, log file not created). Switched to `devctl up`, which supervises the process properly and persists.

### What I learned
- `devctl up` is the reliable way to run the server for browser verification in this environment — it returns after health passes and leaves the service supervised.

### What was tricky to build
- Server backgrounding. `timeout 90 devctl up` killed the supervised service when the timeout fired. Plain `devctl up` returns after health and leaves it running.

### What warrants a second pair of eyes
- The 27.9ms cached-query timing suggests DuckDB actually executed SQL, not just loaded — confirm by triggering a fresh (uncached) query.

### What should be done in the future
- N/A.

### Code review instructions
- `devctl up`; open `http://localhost:8080/view/pbui-gog-duckdb`; badge should read "DuckDB" not "JavaScript fallback".

### Technical details
- Verified on devctl-managed port 8148; `devctl down` after.
