---
Title: Manifest Imports — Design and Implementation
Ticket: MANIFEST-IMPORTS
Status: active
Topics:
    - artifacts
    - react
    - api
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://pkg/artifacts/manifest.go
      Note: ArtifactManifest.Imports + validateManifest + applyManifest
    - Path: repo://pkg/server/server.go
      Note: extraImportsJSON + handleView wiring (template.HTML)
    - Path: repo://pkg/server/templates/jsx-host.html
      Note: ExtraImports splice point in import map
ExternalSources: []
Summary: Per-artifact import-map entries declared in the manifest sidecar, merged into the JSX/TSX host page.
LastUpdated: 2026-07-27T18:30:00Z
WhatFor: Explains how an artifact declares extra module dependencies (e.g. @duckdb/duckdb-wasm) without editing the shared host template.
WhenToUse: Read when adding a third-party dependency to an artifact, or extending the manifest schema.
---




# Manifest Imports — Design and Implementation

## 1. Problem

The JSX/TSX host page (`pkg/server/templates/jsx-host.html`) ships a fixed
import map covering React and a handful of common libraries. An artifact that
does `await import("@duckdb/duckdb-wasm")` fails with
`TypeError: Failed to resolve module specifier` because the bare specifier is
not in the map. The artifact then catches the error and degrades to a
"JavaScript fallback" badge.

Three places the fix could live:

1. **Shared template** — add `@duckdb/duckdb-wasm` to `jsx-host.html`. Simple,
   but every artifact's host page now advertises a dependency it doesn't use,
   and the template grows with every one-off dependency.
2. **Artifact JS** — the artifact resolves the module to an absolute URL itself
   before importing. Works, but pushes server/template knowledge into each
   artifact and is easy to forget.
3. **Per-artifact manifest** — the manifest sidecar declares extra import-map
   entries; the server merges them into the host page for that artifact only.

This ticket implements **option 3**: a new `imports` field on the manifest.

## 2. Design

### 2.1 Manifest schema

A new optional `imports` map on `ArtifactManifest`:

```json
{
  "title": "PBUI · DuckDB Workbench",
  "imports": {
    "@duckdb/duckdb-wasm": "https://esm.sh/@duckdb/duckdb-wasm@1.29.0?bundle"
  }
}
```

- **Keys** are bare module specifiers (e.g. `"@duckdb/duckdb-wasm"`). A key
  containing `:` (an absolute URL) is rejected — it must be a bare specifier
  the import map can resolve.
- **Values** are absolute `http`/`https` URLs or relative paths. Non-http(s)
  absolute schemes (`file://`, etc.) are rejected.

### 2.2 Data flow

```
manifest sidecar (imports field)
   │  loadManifest → validateManifest (reject bad specifiers/schemes)
   ▼
Artifact.Imports map[string]string
   │  handleView (jsx/tsx case)
   ▼
extraImportsJSON(artifact.Imports) → template.HTML
   │  spliced into the import map after the shared entries
   ▼
host page <script type="importmap"> with merged entries
   │  browser resolves bare specifiers
   ▼
await import("@duckdb/duckdb-wasm") succeeds
```

### 2.3 The three changes

1. **`pkg/artifacts/manifest.go`** — add `Imports map[string]string` to
   `ArtifactManifest`; validate keys (bare, non-empty) and values (http/https
   or relative) in `validateManifest`; copy into `Artifact` in `applyManifest`.
2. **`pkg/artifacts/scanner.go`** — add `Imports` field to the `Artifact`
   struct.
3. **`pkg/server/server.go` + `templates/jsx-host.html`** — `handleView` builds
   a JSON fragment from `artifact.Imports` (each key/value `json.Marshal`'d
   for safe escaping) and passes it as `template.HTML` (so `html/template`
   does not HTML-escape the quotes, which would break the JSON). The template
   splices it after the shared entries with a leading comma only when present.

### 2.4 Why `template.HTML`

The import map is JSON inside a `<script type="importmap">`. `html/template`
auto-escapes interpolated strings, turning `"@duckdb"` into `&#34;@duckdb&#34;`,
which is invalid JSON and breaks module resolution. Marking the pre-built
fragment as `template.HTML` opts out of escaping. The fragment is safe because
every key and value is produced by `json.Marshal`, which escapes `"` and `\`
correctly for JSON; the only characters that would need HTML escaping (`<`,
`>`, `&`) cannot appear in a json.Marshal'd string of a plain specifier/URL
unless the specifier itself contains them, which the validation does not
forbid but which is harmless inside a script block. (If we wanted to be
paranoid, we could additionally reject specifiers/URLs containing `<`.)

## 3. Decision records

### Decision: Per-artifact manifest field vs. shared template

- **Context:** DuckDB-Wasm needs a bare-specifier import-map entry, but adding
  it to the shared template bloats every host page.
- **Options considered:**
  1. Add to `jsx-host.html` (shared, always present).
  2. Artifact resolves to absolute URL itself (no server change).
  3. Manifest `imports` field, merged per-artifact.
- **Decision:** Option 3.
- **Rationale:** Only artifacts that declare a dependency pay for it; the
  shared template stays minimal; the mechanism generalizes to any future
  dependency (`sql.js`, `monaco-editor`, …) without touching the template; and
  it composes with the existing manifest override pattern (title/tags/links).
- **Consequences:** A new manifest field to validate and document. Artifacts
  must opt in by declaring their imports.
- **Status:** accepted

### Decision: `template.HTML` for the import-map fragment

- **Context:** `html/template` escapes interpolated strings, breaking the JSON
  import map.
- **Options considered:**
  1. `template.HTML` (opt out of escaping for this pre-built fragment).
  2. Render the whole import map from Go (no static template text).
  3. Use `template.JS` / a custom escaper.
- **Decision:** Option 1.
- **Rationale:** The fragment is built from `json.Marshal`'d key/value pairs, so
  it is already JSON-safe; `template.HTML` is the standard way to inject
  pre-validated markup. Keeps the shared entries as readable static template
  text.
- **Consequences:** The fragment must never contain untrusted HTML; validation
  + `json.Marshal` guarantee this.
- **Status:** accepted

## 4. Test strategy

| Layer | Test | Asserts |
|-------|------|---------|
| Manifest | `TestManifestImportsValidatedAndApplied` | 2 imports load; values correct |
| Manifest | `TestManifestImportsRejectsBadEntries` | scheme-in-key, non-http value, blank value all rejected |
| Host page | `TestHandleViewMergesManifestImportsIntoImportMap` | extra entry present & unescaped; plain artifact has none; shared entries intact |

## 5. References

- `pkg/artifacts/manifest.go` — `ArtifactManifest.Imports`, `validateManifest`, `applyManifest`
- `pkg/artifacts/scanner.go` — `Artifact.Imports`
- `pkg/server/server.go` — `extraImportsJSON`, `handleView` (jsx/tsx case)
- `pkg/server/templates/jsx-host.html` — `{{.ExtraImports}}` splice point
- `imports/pbui-gog-duckdb.manifest.json` — first consumer
