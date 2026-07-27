---
Title: TSX Support — Design and Implementation Guide
Ticket: TSX-SUPPORT
Status: active
Topics:
    - artifacts
    - golang
    - react
    - api
    - cli
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://pkg/artifacts/scanner.go
      Note: Scanner ext switch (line 96) and extractTitle (line 256) — recognize .tsx
    - Path: repo://pkg/jsx/bundle.go
      Note: CompileModule (line 37) uses api.LoaderJSX; GenerateBundle (line 69) iterates .jsx only — add LoaderTSX
    - Path: repo://pkg/jsx/module.go
      Note: BuildModuleSource appends mount code; regexes are TS-safe
    - Path: repo://pkg/server/precompiled.go
      Note: resolve (line 41) early-returns when Type != jsx — must also accept tsx
    - Path: repo://pkg/server/server.go
      Note: handleView (line 575) switches on artifact.Type — add data-presets for tsx
    - Path: repo://pkg/server/templates/jsx-host.html
      Note: Script tag (line 50) emits data-type but not data-presets
ExternalSources: []
Summary: Intern-facing design and implementation guide for adding TypeScript/TSX artifact support to serve-artifacts.
LastUpdated: 2026-07-27T12:30:00Z
WhatFor: Explains the artifact server architecture and exactly how to extend it to serve .tsx files.
WhenToUse: Read before implementing TSX support; use as orientation to the scanner, JSX host page, and esbuild bundle paths.
---







# TSX Support — Design and Implementation Guide

## 1. Executive summary

`serve-artifacts` is a small Go HTTP server that serves Claude.ai artifacts —
self-contained `.html` and `.jsx` files — from a directory on disk. Today it
recognizes only two file types. We want it to recognize a third: `.tsx`
(TypeScript + JSX), which is how some Claude artifacts are authored (for example
the `pbui-gog-duckdb.tsx` and `pbui-landing-duckdb.tsx` files in
`~/Downloads`).

The good news is that the existing pipeline was designed to be type-agnostic.
Three localized, additive changes are sufficient:

1. **Scanner** — recognize the `.tsx` extension and assign it a type.
2. **Runtime fallback path** — tell Babel standalone to use the TypeScript
   preset (one `data-presets` attribute on the `<script>` tag).
3. **Embedded bundle path** — switch esbuild's loader from `LoaderJSX` to
   `LoaderTSX` for `.tsx` files. esbuild already ships TypeScript support; no
   new Go dependency is needed.

No architectural change, no new import-map entries, no rewrite of the module
wrapper or mount code. The work is roughly half a day including tests and a
documentation update.

This guide is written for a new intern who has never seen the codebase. It
explains every part of the system you need to understand, then gives a precise,
phased implementation plan with pseudocode, file references, and API notes.

## 2. Problem statement and scope

### 2.1 Problem

A user drops a `.tsx` file into the artifacts directory and nothing happens —
the file is silently ignored. Concretely, the `pbui-gog-duckdb.tsx` file cannot
be served even though it is a React component that would work if its types were
stripped.

### 2.2 Scope

**In scope:**

- Serving `.tsx` files through both the runtime (Babel) fallback path and the
  precompiled (esbuild) embedded-bundle path.
- Correct title extraction for TSX files.
- `list --type tsx` filtering.
- `artifact push` accepting `.tsx` uploads (type inferred from extension).
- Tests for the scanner, the mount wrapper, and the esbuild loader.
- Documentation update (`adding-artifacts.md`).

**Out of scope:**

- Type *checking*. esbuild and Babel strip types; they do not enforce them.
  This is intentional and correct for an artifact viewer — an artifact should
  render even if `tsc` would complain.
- `.ts` files without JSX. Rare for Claude UI artifacts; can be added later by
  the same mechanism (`LoaderTS`).
- Editor/LSP integration.
- Changing the import map. TSX artifacts import from `"react"` exactly like
  JSX; type-only imports like `import type { FC }` are stripped by both
  esbuild and the Babel TypeScript preset.

### 2.3 Glossary

| Term | Meaning |
|------|---------|
| **Artifact** | A single self-contained file (HTML or JSX/TSX) served by the server. |
| **Scanner** | The component that walks the artifacts directory and builds the in-memory artifact list. |
| **Host page** | The HTML wrapper generated for a JSX/TSX artifact; it loads React, an import map, and the component script. |
| **Runtime fallback path** | Serves raw JSX/TSX to the browser and compiles it client-side with Babel standalone. Used for new/edited files not in the embedded bundle. |
| **Precompiled path** | Serves JS that was compiled at build time by esbuild and embedded in the binary. Used for unchanged known files. |
| **Bundle** | The set of precompiled `.js` files plus a `manifest.json` produced by `go generate`. |
| **Manifest (sidecar)** | A `<artifact-base>.manifest.json` file beside an artifact, carrying title/description/tags/etc. Unrelated to the bundle manifest. |

## 3. Current-state architecture

This section orients you to the codebase. Every part that TSX touches is
described; the parts it does not touch are summarized briefly so you have a
complete mental model.

### 3.1 The request lifecycle

When a browser requests `/view/<name>`, the server does this:

```
GET /view/<name>
   │
   ▼
┌──────────────────────────────────────────────┐
│ handleView (pkg/server/server.go:575)        │
│   1. scanner.FindByName(name)                │
│   2. switch artifact.Type {                  │
│        "html": read file, inject nav, return │
│        "jsx":  render host template          │
│      }                                       │
└──────────────────────────────────────────────┘
```

For a JSX artifact the host template decides between two script paths:

```
JSX artifact rendering
   │
   ├── precompiled.resolve(artifact) succeeds & hash matches?
   │     YES → /compiled/<name>  → <script type="module"> (fast, no Babel)
   │     NO  → /jsx/<name>       → <script type="text/babel" data-type="module">
   │                                  Babel standalone compiles in-browser
   ▼
<div id="root"> is mounted with the component's default export
```

### 3.2 Component map (file references)

| Component | File | Role |
|-----------|------|------|
| Root command | `cmd/serve-artifacts/main.go` | Cobra root, help system. |
| `serve` cmd | `cmd/serve-artifacts/cmds/serve.go` | Starts HTTP server. |
| `list` cmd | `cmd/serve-artifacts/cmds/list.go` | Glazed table/JSON output; `--type` filter. |
| Help docs | `cmd/serve-artifacts/doc/*.md` | Embedded via `doc/doc.go`. |
| **Scanner** | `pkg/artifacts/scanner.go` | Directory walk, type detection, title extraction, manifest + provenance enrichment. |
| Manifest loading | `pkg/artifacts/manifest.go` | Parses `<base>.manifest.json`. |
| **JSX module wrapper** | `pkg/jsx/module.go` | `PrepareSource` / `BuildModuleSource` — regex-rewrite the default export and append mount code. |
| **Bundle generator** | `pkg/jsx/bundle.go` | esbuild compile + manifest write. |
| **Precompiled store** | `pkg/server/precompiled.go` | Loads embedded bundle, `resolve()` by hash. |
| **HTTP handlers** | `pkg/server/server.go` | `handleView`, `handleJSX`, `handleCompiledJSX`, `handleRaw`, index, search, watch. |
| Host template | `pkg/server/templates/jsx-host.html` | HTML wrapper with import map + Babel + script tag. |
| Watcher | `pkg/server/watcher.go` | fsnotify → SSE reload. |
| Bundle CLI | `cmd/precompile-jsx-bundle/main.go` | `go generate` entrypoint. |
| Embedded docs | `cmd/serve-artifacts/doc/adding-artifacts.md` | User-facing tutorial. |

### 3.3 The scanner — type detection (the first touch-point)

In `pkg/artifacts/scanner.go`, the `Scan` method walks the directory tree. For
each file it picks a type by extension (around line 96):

```go
switch filepath.Ext(d.Name()) {
case ".html", ".htm":
    typ = "html"
case ".jsx":
    typ = "jsx"
default:
    return nil   // everything else is silently ignored
}
```

This is why `.tsx` is invisible today: it hits the `default` and is skipped.

Title extraction is also keyed on type (`extractTitle`, line 256):

```go
func extractTitle(path string, artifactType string) string {
    switch artifactType {
    case "html": return extractHTMLTitle(path)   // first <title> in 4KB
    case "jsx": return extractJSXComponentName(path)
    default:     return ""
    }
}
```

`extractJSXComponentNameFromSource` uses regexes for
`export default function App(`, `export default class App`, and
`export default App;`. All of these are valid TypeScript too, so the function
works on TSX unmodified — it just never gets called because the type never
becomes `"jsx"` for a `.tsx` file.

### 3.4 The JSX host page (the second touch-point)

`handleView` (`pkg/server/server.go:579`) switches on `artifact.Type`. For
`"jsx"` it computes two flags and renders `jsx-host.html`:

```go
case "jsx":
    scriptSrc := "/jsx/" + artifact.Name
    scriptType := "text/babel"
    loadBabel := true
    if entry, err := s.precompiled.resolve(artifact); err == nil && entry != nil {
        scriptSrc = "/compiled/" + artifact.Name
        scriptType = "module"
        loadBabel = false
    }
    s.jsxHostTemplate.Execute(w, map[string]interface{}{
        "Title": artifact.Title, "Watch": s.watch, "Embed": embed,
        "ScriptSrc": scriptSrc, "ScriptType": scriptType, "LoadBabel": loadBabel,
    })
```

The template (`pkg/server/templates/jsx-host.html:50`) emits the script tag:

```html
<script type="{{.ScriptType}}" {{if .LoadBabel}}data-type="module"{{end}} src="{{.ScriptSrc}}"></script>
```

**Why this breaks for TSX:** Babel standalone, with no preset specified, uses its
default presets (JSX + flow). It does **not** understand TypeScript syntax. A
file containing `interface Foo {}` or `function App(props: Props)` will fail to
parse and the page renders blank. The fix is to add
`data-presets="typescript,react"` so Babel strips types *and* transforms JSX.

### 3.5 The module wrapper (mostly type-agnostic)

`pkg/jsx/module.go` rewrites the default export into a named binding and
appends mount code. For example:

```go
// input
export default function App() { ... }
// becomes (PrepareSource)
function App() { ... }
const __artifactDefault = App;

// then (BuildModuleSource) appends:
import { createRoot as __artifactCreateRoot } from "react-dom/client";
import * as __artifactReactNS from "react";
const __artifactRoot = __artifactCreateRoot(document.getElementById("root"));
__artifactRoot.render(__artifactReactNS.createElement(__artifactDefault));
```

The regexes (`defaultExportNamedFunctionRe` etc.) capture `App` from
`export default function App(` and stop at `(`, so TypeScript return-type
annotations like `export default function App(): JSX.Element {` are handled
correctly — the `: JSX.Element` becomes part of the function signature, which
the downstream compiler (Babel-TS or esbuild) strips. **No change needed
here for TSX.** The only thing to verify is that the appended mount block has no
TypeScript annotations; it does not (it is plain JS), so it is TS-safe.

### 3.6 The esbuild bundle (the third touch-point)

`pkg/jsx/bundle.go` compiles each `.jsx` at build time:

```go
func CompileModule(moduleSource string, sourcefile string) (string, error) {
    result := api.Transform(moduleSource, api.TransformOptions{
        Loader:      api.LoaderJSX,   // <-- only JSX
        Format:      api.FormatESModule,
        Target:      api.ES2020,
        JSX:         api.JSXTransform,
        JSXFactory:  "React.createElement",
        JSXFragment: "React.Fragment",
        Sourcefile:  sourcefile,
    })
    ...
}
```

And `GenerateBundle` only iterates `.jsx` files (line 74):

```go
if entry.IsDir() || filepath.Ext(entry.Name()) != ".jsx" { continue }
```

esbuild already supports TypeScript. The constant `api.LoaderTSX` means
"TypeScript + JSX": strip types and transform JSX in one pass. No new module
needs to be added to `go.mod`.

### 3.7 The precompiled store

`pkg/server/precompiled.go` loads the embedded bundle and offers `resolve()`,
which returns a `*BundleEntry` only if the on-disk file's SHA-256 matches the
bundle's stored hash:

```go
func (b *precompiledBundle) resolve(artifact *artifacts.Artifact) (*jsx.BundleEntry, error) {
    if b == nil || artifact == nil || artifact.Type != "jsx" {   // <-- currently JSX-only
        return nil, nil
    }
    entry, ok := b.entries[artifact.Name]
    ...
    if jsx.SourceSHA256(sourceBytes) != entry.SourceSHA256 { return nil, nil }
    return &entry, nil
}
```

This is a fourth small touch-point: `resolve` currently early-returns for
anything that is not `"jsx"`. To let TSX artifacts use the precompiled path, we
must accept `"tsx"` here too.

### 3.8 The `list` command and the API verbs

`cmd/serve-artifacts/cmds/list.go` filters with `if s.FilterType != "" && a.Type != s.FilterType`
(line 77). Because it reads `artifact.Type` generically, `--type tsx` will "just
work" once the scanner emits `Type: "tsx"`. The help string currently reads
`"Filter by type (html, jsx)"` and should be updated to include `tsx`.

The remote `artifact push` infers type from extension; verify that path accepts
`.tsx` (see Gap 6 below).

## 4. Gap analysis

| # | Gap | Where | Severity |
|---|-----|-------|----------|
| 1 | Scanner ignores `.tsx` | `scanner.go:96` | Blocks discovery |
| 2 | Title extraction has no `tsx` case | `scanner.go:256` | Blocks titles (falls back to filename) |
| 3 | Host page never sets `data-presets` for TS | `server.go:598`, `jsx-host.html:50` | TSX renders blank in fallback mode |
| 4 | esbuild uses `LoaderJSX` only | `bundle.go:40` | TSX won't precompile |
| 5 | Bundle generator skips non-`.jsx` | `bundle.go:74` | TSX excluded from bundle |
| 6 | `resolve()` early-returns non-`jsx` | `precompiled.go:42` | TSX can't use precompiled path |
| 7 | `list --type` help omits `tsx` | `list.go:52` | Cosmetic but misleading |
| 8 | `artifact push` type inference / validation | `server.go` push handler | Verify `.tsx` is accepted |
| 9 | No tests for TSX | `*_test.go` | Quality |
| 10 | Docs don't mention TSX | `adding-artifacts.md` | Onboarding |

## 5. Proposed design

### 5.1 Core decision: distinct `tsx` type vs. reusing `jsx`

### Decision: TSX gets its own artifact type string

- **Context:** We could either treat `.tsx` as `Type == "jsx"` (and infer
  TS-ness from the file extension later) or introduce a distinct
  `Type == "tsx"`.
- **Options considered:**
  1. Reuse `"jsx"` everywhere; branch on `filepath.Ext` where a loader/preset
     is needed.
  2. Introduce `"tsx"` as a first-class type.
- **Decision:** Introduce `"tsx"`.
- **Rationale:** The loader/preset choice is explicit and testable; `list
  --type tsx` works naturally; the `list`/API verbs read `Type` generically so
  there is no extra wiring; and it keeps the "what compiler do we need" question
  answered in one place (the type) rather than re-derived from the extension in
  four different handlers.
- **Consequences:** Five `case "jsx":` sites must also accept `"tsx"` (they
  are listed in the implementation plan). This is a small, mechanical spread.
  Validates: `list --type tsx`, blank-page fix, precompilation of `.tsx`.
- **Status:** accepted

### 5.2 Data flow after the change

```
GET /view/pbui-gog-duckdb
   │
   ▼
scanner returns Artifact{Type:"tsx", Name:"pbui-gog-duckdb", Title:"PBUI ..."}
   │
   ▼
handleView: case "tsx" (handled with "jsx")
   │
   ├── resolve(artifact) — now accepts "tsx"
   │     hash matches bundle entry?
   │       YES → /compiled/<name>  <script type="module">
   │       NO  → /jsx/<name>      <script type="text/babel"
   │                                 data-type="module"
   │                                 data-presets="typescript,react">
   ▼
Babel strips types + transforms JSX → React mounts <div id="root">
```

### 5.3 The three code changes

**Change A — Scanner** (`pkg/artifacts/scanner.go`):

```go
switch filepath.Ext(d.Name()) {
case ".html", ".htm": typ = "html"
case ".jsx":          typ = "jsx"
case ".tsx":          typ = "tsx"   // NEW
default:              return nil
}
```

And `extractTitle`:

```go
switch artifactType {
case "html": return extractHTMLTitle(path)
case "jsx":  return extractJSXComponentName(path)
case "tsx":  return extractJSXComponentName(path)  // NEW — same regexes work
}
```

**Change B — Host page** (`pkg/server/server.go` + `templates/jsx-host.html`):

Add a `Presets` template field. In `handleView`, treat `"tsx"` exactly like
`"jsx"` for routing, but when building the fallback script set the presets:

```go
case "jsx", "tsx":   // NEW: accept both
    scriptSrc := "/jsx/" + artifact.Name
    scriptType := "text/babel"
    loadBabel := true
    presets := ""
    if artifact.Type == "tsx" {
        presets = "typescript,react"
    }
    if entry, err := s.precompiled.resolve(artifact); err == nil && entry != nil {
        scriptSrc = "/compiled/" + artifact.Name
        scriptType = "module"
        loadBabel = false
    }
    // pass Presets into the template map
```

Template:

```html
<script type="{{.ScriptType}}"
  {{if .LoadBabel}}data-type="module"{{end}}
  {{if .Presets}}data-presets="{{.Presets}}"{{end}}
  src="{{.ScriptSrc}}"></script>
```

**Change C — esbuild loader** (`pkg/jsx/bundle.go`):

```go
func CompileModule(moduleSource, sourcefile string, isTSX bool) (string, error) {
    loader := api.LoaderJSX
    if isTSX { loader = api.LoaderTSX }
    result := api.Transform(moduleSource, api.TransformOptions{
        Loader: loader,
        Format: api.FormatESModule,
        Target: api.ES2020,
        JSX: api.JSXTransform,
        JSXFactory: "React.createElement",
        JSXFragment: "React.Fragment",
        Sourcefile: sourcefile,
    })
    ...
}
```

And `GenerateBundle` iterates both extensions:

```go
for _, entry := range entries {
    ext := filepath.Ext(entry.Name())
    if entry.IsDir() || (ext != ".jsx" && ext != ".tsx") { continue }
    isTSX := ext == ".tsx"
    name := strings.TrimSuffix(entry.Name(), ext)
    ...
    compiled, err := CompileModule(moduleSource, entry.Name(), isTSX)
    ...
}
```

**Change D — `resolve()`** (`pkg/server/precompiled.go`):

```go
if b == nil || artifact == nil || (artifact.Type != "jsx" && artifact.Type != "tsx") {
    return nil, nil
}
```

### 5.4 API references

#### Scanner type detection — `pkg/artifacts/scanner.go:96`
#### `handleView` — `pkg/server/server.go:579`
#### Host template script tag — `pkg/server/templates/jsx-host.html:50`
#### esbuild transform — `pkg/jsx/bundle.go:37` (`CompileModule`)
#### Bundle iteration — `pkg/jsx/bundle.go:69` (`GenerateBundle`)
#### `resolve()` — `pkg/server/precompiled.go:41`

### 5.5 What does NOT change

- **Import map** (`jsx-host.html`): TSX imports `"react"` identically; type-only
  imports are stripped by esbuild/Babel-TS.
- **Manifest sidecar system**: fully type-agnostic.
- **Hash-based precompiled-vs-fallback decision**: keyed on `SourceSHA256`,
  works for any source bytes.
- **Routes** (`/view`, `/compiled`, `/jsx`, `/raw`): name-based, not
  extension-based.
- **Watch/SSE**: file-type-agnostic.
- **Module wrapper regexes** (`pkg/jsx/module.go`): TS-safe because they stop
  at `(` before type annotations.

## 6. Decision records

### Decision: Use Babel `data-presets="typescript,react"` rather than shipping a second compiler

- **Context:** The fallback path compiles in the browser via Babel standalone.
  TSX needs type stripping.
- **Options considered:**
  1. Add `data-presets="typescript,react"`.
  2. Replace Babel standalone with a client-side esbuild WASM build.
- **Decision:** Option 1.
- **Rationale:** Zero new dependencies; one attribute change; Babel's
  `typescript` preset is purpose-built for this and strips types + transforms
  JSX in one pass. esbuild WASM would be a larger payload and a bigger wiring
  change for no artifact-viewer benefit (we don't type-check).
- **Consequences:** TSX fallback files are slightly slower to compile in-browser
  than JSX (more syntax to process) but only on first load. Precompiled TSX
  bypasses Babel entirely.
- **Status:** accepted

### Decision: esbuild `LoaderTSX` rather than separate type-strip + JSX passes

- **Context:** The bundle path must compile TSX to JS at build time.
- **Options considered:**
  1. `api.LoaderTSX` (one pass: strip types + JSX).
  2. Two esbuild passes (TS then JSX).
- **Decision:** Option 1.
- **Rationale:** esbuild's `LoaderTSX` does both in one transform; it is the
  documented loader for `.tsx` files. Two passes would double the work and
  complicate source mapping.
- **Consequences:** None; this is the standard esbuild usage.
- **Status:** accepted

## 7. Pseudocode and key flows

### 7.1 Scanner discovery (after change)

```
for each file in dir (recursive):
    ext = extension(file)
    if ext in {".manifest.json"}: record manifest; continue
    if ext == ".html" or ".htm": type = "html"
    elif ext == ".jsx":           type = "jsx"
    elif ext == ".tsx":           type = "tsx"   # NEW
    else: continue   # ignored
    title = extractTitle(path, type)
    artifact = {Name, Type, Title, Path, ...}
    apply manifest + provenance overlay
    append(artifacts, artifact)
```

### 7.2 View routing (after change)

```
handleView(name):
    artifact = scanner.FindByName(name)
    switch artifact.Type:
        "html": serve HTML with injected nav
        "jsx", "tsx":                       # NEW: handle tsx with jsx
            src, type, babel, presets = "/jsx/"+name, "text/babel", true, ""
            if artifact.Type == "tsx": presets = "typescript,react"
            entry = precompiled.resolve(artifact)   # accepts tsx now
            if entry != nil:
                src = "/compiled/"+name; type = "module"; babel = false; presets = ""
            render jsx-host.html with {src, type, babel, presets, ...}
```

### 7.3 Bundle generation (after change)

```
GenerateBundle(sourceDir, outputDir):
    for entry in readdir(sourceDir):
        ext = extension(entry)
        if isdir or ext not in {".jsx", ".tsx"}: continue   # NEW
        isTSX = (ext == ".tsx")
        name = basename without ext
        source = read(entry)
        module = BuildModuleSource(source)   # unchanged, TS-safe
        compiled = CompileModule(module, entry.name, isTSX)   # NEW param
        write(outputDir, name+".js", compiled)
        manifest.add(entry with SourceSHA256(source))
    write(outputDir, "manifest.json", manifest)
```

## 8. Implementation phases

### Phase 1 — Scanner + bundle (precompiled path)

Goal: a `.tsx` in `imports/` is discovered and, after `go generate`, served
via the precompiled path with no Babel.

1. Edit `pkg/artifacts/scanner.go`: add `.tsx` to the extension switch and to
   `extractTitle`.
2. Edit `pkg/jsx/bundle.go`: add `isTSX` param to `CompileModule`; iterate
   `.tsx` in `GenerateBundle`.
3. Edit `pkg/server/precompiled.go`: accept `"tsx"` in `resolve`.
4. Add a TSX fixture (e.g. a typed counter) to `imports/`.
5. `go generate ./pkg/server && go build ./cmd/serve-artifacts`.
6. Verify: `./serve-artifacts list --dir ./imports` shows the TSX file; viewing
   it renders without Babel (network tab: `/compiled/...` 200, no babel.min.js).

### Phase 2 — Runtime fallback path (Babel)

Goal: an edited/un-bundled TSX renders via Babel in-browser.

1. Edit `pkg/server/server.go` `handleView`: handle `"tsx"` alongside `"jsx"`,
   set `presets = "typescript,react"` when fallback.
2. Edit `pkg/server/templates/jsx-host.html`: add `{{.Presets}}` to the script
   tag.
3. Verify: edit the TSX fixture (so its hash no longer matches the bundle),
   reload `/view/<name>` — Babel loads, `data-presets` is set, the page
   renders.

### Phase 3 — CLI / API / docs

1. Update `cmd/serve-artifacts/cmds/list.go` help string to mention `tsx`.
2. Verify `artifact push --file foo.tsx` is accepted (type inferred). If the
   push handler validates against an allow-list, add `tsx`.
3. Update `cmd/serve-artifacts/doc/adding-artifacts.md`: add a TSX row to the
   types table and a short "TypeScript is supported; types are stripped, not
   checked" note.
4. Update README "How it works" if it lists extensions.

### Phase 4 — Tests

1. `pkg/server/jsx_test.go`: add a TSX source fixture with a type annotation,
   assert `BuildModuleSource` produces mountable output and `CompileModule`
   with `isTSX=true` succeeds.
2. Scanner test: a `.tsx` in a temp dir is discovered with `Type == "tsx"`.
3. Bundle test: `GenerateBundle` on a dir with a `.tsx` produces a `.js` and a
   manifest entry.

### Phase 5 — Commit + final verify

1. `gofmt -w`, `go test ./... -count=1`, `go vet ./...`.
2. Commit per phase (or per logical unit), with diary entries.
3. End-to-end: serve the real `~/Downloads/pbui-gog-duckdb.tsx` and confirm it
   renders.

## 9. Test strategy

| Layer | Test | File |
|-------|------|------|
| Scanner | `.tsx` discovered with `Type=="tsx"` and correct title | `pkg/artifacts/scanner_test.go` (new or existing) |
| Module wrapper | TSX with `: JSX.Element` annotation mounts cleanly | `pkg/server/jsx_test.go` |
| Bundle | `GenerateBundle` compiles a `.tsx` to `.js` | `pkg/jsx/bundle_test.go` |
| End-to-end | serve a TSX, `GET /view/<name>` returns 200 and the host page sets `data-presets` | manual + integration |

**Type-checking policy (test it):** write a TSX fixture that contains a
deliberate type error (e.g. `const n: number = "string"`). Assert it still
compiles and renders — proving types are stripped, not enforced. This guards
the "viewer, not compiler" contract.

## 10. Risks, alternatives, and open questions

### Risks

- **Babel preset availability:** `data-presets="typescript,react"` assumes the
  Babel standalone bundle includes both presets. The default unpkg build does.
  If a future CSP or custom Babel build omits them, TSX fallback breaks. Low
  risk; verify with the duckdb fixture.
- **esbuild version:** `LoaderTSX` has existed in esbuild for years. The pinned
  version in `go.sum` certainly supports it. Verify by compiling a fixture.
- **Non-React TSX:** if a TSX artifact sets a custom `jsxImportSource` or uses
  `preact`, the current `JSXFactory: "React.createElement"` would be wrong.
  Out of scope (same limitation exists for JSX today); document it.

### Alternatives considered

- **Client-side esbuild WASM** instead of Babel. Rejected: bigger payload, more
  wiring, no viewer benefit (we don't type-check).
- **Stripping types with a regex pre-pass.** Rejected: fragile; esbuild and
  Babel already do it correctly.

### Open questions

1. Should `.ts` (no JSX) also be supported? Decision: defer unless a real
   artifact needs it; the mechanism (`LoaderTS`) is identical.
2. Should the bundle store the original extension so future tooling can tell
   JS/TSX origins apart? Optional enhancement; not required for serving.

## 11. References

### Key files (absolute paths)

- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/scanner.go` — scanner, ext switch (line 96), title (line 256)
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/jsx/module.go` — `PrepareSource`, `BuildModuleSource`
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/jsx/bundle.go` — `CompileModule` (line 37), `GenerateBundle` (line 69)
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/precompiled.go` — `resolve` (line 41)
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/server.go` — `handleView` (line 575), `handleJSX` (line 658)
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/templates/jsx-host.html` — script tag (line 50)
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/cmd/serve-artifacts/cmds/list.go` — `--type` help (line 52)
- `/home/manuel/code/wesen/2026-03-29--serve-claude-experiments/cmd/serve-artifacts/doc/adding-artifacts.md` — user docs

### External APIs

- **esbuild Go API:** `github.com/evanw/esbuild/pkg/api` — `Transform`,
  `TransformOptions`, `LoaderTSX`, `LoaderJSX`. Docs: https://esbuild.github.io/api/
- **Babel standalone:** loaded from `https://unpkg.com/@babel/standalone`. Presets
  passed via `data-presets` on the `<script>` tag. The `typescript` preset:
  https://babeljs.io/docs/babel-preset-typescript
- **esm.sh import map:** `https://esm.sh/react@18.3.1` etc. (in `jsx-host.html`).

### Related tickets

- `SERVE-ARTIFACTS--standalone-go-server-for-claude-ai-artifacts` — the original
  server design.
- `HYBRID-JSX-BUNDLE--precompile-known-jsx-artifacts-into-an-embedded-bundle-with-runtime-fallback`
  — the precompiled/fallback split this change extends.
