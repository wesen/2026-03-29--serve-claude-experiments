---
Title: Diary
Ticket: TSX-SUPPORT
Status: active
Topics:
    - artifacts
    - golang
    - react
    - diary
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://pkg/artifacts/scanner.go
      Note: Added .tsx ext + extractTitle tsx case (commit ee2e5ec)
    - Path: repo://pkg/artifacts/writer.go
      Note: ExtensionForType tsx (commit 8060e8b)
    - Path: repo://pkg/jsx/bundle.go
      Note: CompileModule isTSX + LoaderTSX (commit ee2e5ec)
    - Path: repo://pkg/server/server.go
      Note: handleView jsx,tsx + presets (commits 6e3e22d, 8060e8b)
ExternalSources: []
Summary: Chronological implementation diary for TSX support.
LastUpdated: 2026-07-27T13:00:00Z
WhatFor: Record the step-by-step implementation of TSX artifact support.
WhenToUse: Read before resuming TSX-SUPPORT work.
---





# Diary

## Goal

Implement TypeScript/TSX artifact support in `serve-artifacts` so that `.tsx`
files are discovered, served via both the precompiled (esbuild) and runtime
(Babel) paths, listed/filtered, and pushable — with tests and docs.

## Step 1: Ticket, design doc, and reMarkable upload

Created the `TSX-SUPPORT` docmgr ticket and wrote an intern-facing design and
implementation guide covering the request lifecycle, component map, the three
touch-points (scanner, host page, esbuild loader) plus `resolve()`, a gap
analysis, decision records (distinct `tsx` type; Babel `typescript` preset;
esbuild `LoaderTSX`), pseudocode for discovery/view/bundle flows, a 5-phase
implementation plan, and a test strategy anchored to the "types are stripped,
not enforced" contract. Related the key files and uploaded the bundle (design +
diary) to reMarkable.

### Prompt Context

**User prompt (verbatim):** "Create a new docmgrt icket and Create a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet point sand pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable. (Can be more concise since the project is not all that complex). Then implement step by step, keep a detailed diary as you work and commit at appropriate intervals."

**Assistant interpretation:** Create a docmgr ticket for TSX support with a concise but thorough intern-facing design/implementation guide, upload it to reMarkable, then implement TSX support incrementally with a diary and commits.

**Inferred user intent:** Onboard a new intern to the codebase via the guide while concretely delivering TSX support, with an auditable trail.

### What I did
- `docmgr ticket create-ticket --ticket TSX-SUPPORT --title "Add TypeScript (TSX) artifact support to serve-artifacts" --topics artifacts,golang,react,api,cli`
- `docmgr doc add --ticket TSX-SUPPORT --doc-type design-doc --title "TSX Support — Design and Implementation Guide"`
- `docmgr doc add --ticket TSX-SUPPORT --doc-type reference --title "Diary"`
- Wrote `design-doc/01-...md` (architecture, gap analysis, decision records, pseudocode, phased plan, test strategy, references).
- Fixed frontmatter `LastUpdated: ""` → valid RFC3339 (doctor passes clean).
- `docmgr doc relate` for scanner.go, bundle.go, server.go, jsx-host.html, precompiled.go, module.go.
- `remarquee upload bundle --dry-run` then real upload → `/ai/2026/07/27/TSX-SUPPORT/TSX-SUPPORT — design + diary.pdf`.

### Why
A written, evidence-backed design reduces intern ramp-up and lets implementation proceed against a fixed contract.

### What worked
- Doctor: "All checks passed".
- reMarkable listing confirmed: `[f] TSX-SUPPORT — design + diary`.

### What didn't work
- First `docmgr doc relate` failed: `LastUpdated: ""` is not a valid YAML time. Fixed by setting it to a real RFC3339 timestamp.

### What I learned
- docmgr frontmatter time fields cannot be empty strings; always set `LastUpdated` to a real timestamp.

### What was tricky to build
- The design had to be precise about which of the five `case "jsx"` sites needed the `tsx` companion, without overstating the change. Resolved by enumerating each site with line numbers in the gap analysis.

### What warrants a second pair of eyes
- The decision to introduce a distinct `tsx` type (vs. reusing `jsx`) spreads one extra condition across five sites. Confirm all five are covered (scanner, handleView, handleCompiledJSX, handleJSX, resolve).

### What should be done in the future
- Consider also supporting `.ts` (LoaderTS) if a real artifact needs it.

### Code review instructions
- Read `design-doc/01-...md` sections 3–8; cross-check the five `case "jsx"` sites against section 4 (Gap analysis).

### Technical details
- Ticket: `ttmp/2026/07/27/TSX-SUPPORT--add-typescript-tsx-artifact-support-to-serve-artifacts/`
- reMarkable: `/ai/2026/07/27/TSX-SUPPORT/`

## Step 2: Phase 1 — scanner, esbuild LoaderTSX, precompiled resolve

Implemented the precompiled path so a `.tsx` in `imports/` is discovered and,
after `go generate`, served as embedded JS with no Babel. Baseline `go build`
and `go test ./...` were green before starting.

### What I did
- `pkg/artifacts/scanner.go`: added `case ".tsx": typ = "tsx"` to the extension switch; added `case "jsx", "tsx":` to `extractTitle`.
- `pkg/jsx/bundle.go`: `CompileModule(moduleSource, sourcefile string, isTSX bool)` — selects `api.LoaderTSX` when `isTSX`; `GenerateBundle` now iterates `.tsx` alongside `.jsx`, passing `isTSX`.
- `pkg/server/precompiled.go`: `resolve()` accepts `"tsx"` as well as `"jsx"`.
- `pkg/server/server.go`: `handleCompiledJSX` and `handleJSX` guards accept `"tsx"` (`sed` replace of the two `artifact.Type != "jsx"` sites).
- Added fixture `imports/tsdemo.tsx` (typed counter with `: JSX.Element`, `useState<number>`, `: number`).
- `go generate ./pkg/server` → produced `pkg/server/precompiled/tsdemo.js` with types stripped and JSX transformed.
- Tests: `TestScanDiscoversTSX` (scanner_recursive_test.go), `TestGenerateBundleCompilesTSX` (bundle_test.go, asserts `interface Props`, `: number`, `JSX.Element` are absent and that a deliberate `const bad: number = "not a number"` still compiles).

### Why
Phase 1 makes TSX visible and precompilable — the fastest, no-Babel path — and proves the "strip, don't check" contract with a test.

### What worked
- `./serve-artifacts list --dir ./imports` shows `tsdemo` with `type=tsx`, `title=Tsdemo`.
- esbuild output: `useState<number>(0)` → `useState(0)`, `: JSX.Element` gone.
- `go test ./...` all green.

### What didn't work
- None.

### What I learned
- The JSX component-name regexes (`export\s+default\s+function\s+([A-Za-z_]\w*)\s*\(`) are TS-safe because they capture the identifier and stop at `(`, before any return-type annotation.

### What was tricky to build
- `CompileModule` is internal to `pkg/jsx` and called only by `GenerateBundle`, so the signature change had a single non-test caller — no wider breakage.

### What warrants a second pair of eyes
- The two `sed`-edited guards in server.go (lines 628, 660) — verify they read `!= "jsx" && != "tsx"` and not something mangled.

### What should be done in the future
- N/A (Phase 2 handles the fallback path).

### Code review instructions
- `git show ee2e5ec`; run `go test ./pkg/artifacts/ ./pkg/jsx/ -v -run TSX`.

### Technical details
- Commits: `17511bd` (pbui imports, prior turn's work), `ee2e5ec` (Phase 1).

## Step 3: Phase 2 — Babel fallback sets data-presets

Implemented the runtime fallback path so an edited/un-bundled TSX renders via
Babel in-browser.

### What I did
- `pkg/server/server.go` `handleView`: `case "jsx", "tsx":` (both handled together); when fallback is selected and `artifact.Type == "tsx"`, set `presets = "typescript,react"`; pass a new `Presets` field into the template map. Precompiled mode clears `presets` (no Babel, `type="module"`).
- `pkg/server/templates/jsx-host.html`: script tag gains `{{if .Presets}}data-presets="{{.Presets}}"{{end}}`.
- Verified live: precompiled tsdemo → `<script type="module" src="/compiled/tsdemo">`; after appending a comment (hash mismatch) → `<script type="text/babel" data-type="module" data-presets="typescript,react" src="/jsx/tsdemo">`.
- Test: `TestHandleViewTSXFallbackSetsPresets` (precompiled_test.go) — asserts presets present in fallback and absent in precompiled mode.

### What worked
- Both paths render the correct script tag attributes; `/jsx/` and `/compiled/` return `text/javascript` 200.

### What was tricky to build
- The template emits a double space when `Presets` is empty (`{{if .LoadBabel}}...{{end}} {{if .Presets}}...{{end}}`). Harmless — browsers normalize whitespace — so left as-is for template readability.

### What warrants a second pair of eyes
- That `presets` is reset to `""` in the precompiled branch (it is), so a tsx artifact that happens to be precompiled never leaks `data-presets` into a `type="module"` tag.

### What should be done in the future
- N/A.

### Code review instructions
- `git show 6e3e22d`; `go test ./pkg/server/ -run TSXFallback -v`.

### Technical details
- Commit: `6e3e22d`.

## Step 4: Phase 3 — push accepts tsx, CLI infers, docs, duckdb fixture

Wired the API/CLI/docs so TSX is a first-class type end to end.

### What I did
- `pkg/artifacts/writer.go` `ExtensionForType`: `case "tsx": return ".tsx", nil`.
- `cmd/serve-artifacts/cmds/artifact.go`: push infers `tsx` from `.tsx`; help strings for `--type`/`--file` mention tsx.
- `cmd/serve-artifacts/cmds/list.go`: `--type` help → `(html, jsx, tsx)`.
- Doc comments: `scanner.go` `Artifact.Type`, `artifactapi.go` `pushRequest.Type`.
- Docs: `adding-artifacts.md` (types table tsx row, new "Adding a TSX artifact" section with a `typed-counter.tsx` example, troubleshooting, intro); `README.md` intro + "Adding artifacts".
- Tests: `TestExtensionForType` adds `tsx`; `TestPushAcceptsTSX` pushes a typed component, asserts `.tsx` on disk + `?type=tsx` visibility.
- Fixture: imported the real `~/Downloads/pbui-gog-duckdb.tsx` + manifest; `go generate` → `pbui-gog-duckdb.js`. Verified live: title "PBUI · DuckDB Workbench", served at `/compiled/pbui-gog-duckdb` (200).

### What worked
- `./serve-artifacts list --type tsx` lists both tsx artifacts; `artifact push` help shows `.html, .jsx, or .tsx`; push test green.
- esbuild compiled the 140 KB real-world TSX with no errors.

### What didn't work
- None.

### What I learned
- `push` takes `type` from the request body/form, not the uploaded filename; the CLI `artifact push` is what infers from the file extension. So the server-side change was only `ExtensionForType`; the CLI change was the inference switch.

### What warrants a second pair of eyes
- `ExtensionForType` is the single push type validator — confirm nothing else allows/disallows types out of band.

### What should be done in the future
- Optionally support `.ts` (LoaderTS) via the same mechanism if a non-JSX TS artifact appears.

### Code review instructions
- `git show 8060e8b`; `./serve-artifacts artifact push --help | grep -A2 type`; `go test ./... -count=1`.

### Technical details
- Commit: `8060e8b`. Bundle now has 21 entries (added tsdemo + pbui-gog-duckdb).

## Step 5: Phase 4/5 — tests, full verify, final state

### What I did
- Collected TSX tests across layers: `TestScanDiscoversTSX` (scanner), `TestGenerateBundleCompilesTSX` (esbuild strip-not-check contract), `TestHandleViewTSXFallbackSetsPresets` (host page), `TestPushAcceptsTSX` (API), `TestExtensionForType` (writer).
- `gofmt -w pkg/ cmd/`; `go vet ./...` clean; `go test ./... -count=1` all green.

### What worked
- All packages pass; the deliberate type-violation fixture (`const bad: number = "not a number"`) still compiles, proving the "strip, not check" contract.

### What didn't work
- None.

### What I learned
- The whole feature was ~5 small, additive edits because the pipeline was type-agnostic by design; the riskiest-looking piece (the regex module wrapper) needed no change at all.

### What warrants a second pair of eyes
- The five `case "jsx"` sites that gained a `tsx` companion: scanner ext switch, scanner `extractTitle`, `handleView`, `handleCompiledJSX`, `handleJSX`, `resolve`. All covered and tested.

### What should be done in the future
- Re-upload the (now content-complete) design+diary bundle to reMarkable so the device copy matches the final diary.

### Code review instructions
- `go test ./... -count=1`; `git log --oneline -4` (commits ee2e5ec, 6e3e22d, 8060e8b).

### Technical details
- TSX tests: 4 functions, 6 sub-assertions, all PASS.
