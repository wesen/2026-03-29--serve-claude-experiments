# Changelog

## 2026-07-27

- Initial workspace created


## 2026-07-27

Added manifest imports field: per-artifact import-map entries merged into the JSX/TSX host page (manifest.go, scanner.go, server.go, jsx-host.html). Fixes pbui-gog-duckdb fallback.

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/manifest.go — Imports field + validation


## 2026-07-27

Fixed HTML-escaping of import-map fragment via template.HTML (was &#34; breaking JSON)

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/server.go — extraImportsJSON returns template.HTML


## 2026-07-27

Tests: manifest validation (2) + host-page merge (1, 2 subtests); full suite green; verified live badge=DuckDB

