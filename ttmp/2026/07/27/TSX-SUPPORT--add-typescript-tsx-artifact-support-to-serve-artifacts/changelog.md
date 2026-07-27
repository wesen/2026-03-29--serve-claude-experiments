# Changelog

## 2026-07-27

- Initial workspace created


## 2026-07-27

Created TSX-support design doc with intern-facing architecture guide and phased implementation plan

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/ttmp/2026/07/27/TSX-SUPPORT--add-typescript-tsx-artifact-support-to-serve-artifacts/design-doc/01-tsx-support-design-and-implementation-guide.md — primary design doc


## 2026-07-27

Phase 1 (ee2e5ec): scanner .tsx, esbuild LoaderTSX, resolve accepts tsx, fixture + tests

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/jsx/bundle.go — CompileModule isTSX


## 2026-07-27

Phase 2 (6e3e22d): Babel fallback sets data-presets=typescript,react; host-page test

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/templates/jsx-host.html — Presets conditional


## 2026-07-27

Phase 3 (8060e8b): push accepts tsx, CLI infers, docs, pbui-gog-duckdb.tsx fixture, bundle regen (21 entries)

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/writer.go — ExtensionForType tsx


## 2026-07-27

Phase 4/5: full test suite green (4 TSX tests across scanner/bundle/server/writer); gofmt+vet clean

