# Tasks

## TODO

- [ ] (optional) Support `.ts` (LoaderTS) if a non-JSX TypeScript artifact appears.

## Done

- [x] Create TSX-SUPPORT ticket + intern-facing design/implementation guide
- [x] Upload design+diary bundle to reMarkable (/ai/2026/07/27/TSX-SUPPORT)
- [x] Phase 1: scanner recognizes .tsx; esbuild LoaderTSX; resolve accepts tsx; fixture + tests (commit ee2e5ec)
- [x] Phase 2: Babel fallback sets data-presets=typescript,react; host-page test (commit 6e3e22d)
- [x] Phase 3: push accepts tsx, CLI infers type from .tsx, docs updated, pbui-gog-duckdb.tsx fixture (commit 8060e8b)
- [x] Phase 4/5: full test suite green (4 TSX tests); gofmt + go vet clean
- [x] Diary complete through Step 5; changelog + file relations updated
