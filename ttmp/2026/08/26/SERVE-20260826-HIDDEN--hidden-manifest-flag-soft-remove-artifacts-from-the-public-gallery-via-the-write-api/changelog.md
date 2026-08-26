# Changelog

## 2026-08-26

- Initial workspace created


## 2026-08-26

Step 1: add Hidden flag to ArtifactManifest and Artifact; applyManifest copies it. Scan/FindByName still return hidden artifacts (commit e386e93)

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/manifest.go — Hidden field on ArtifactManifest + applyManifest copies it
- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/scanner.go — Artifact.Hidden populated from manifest


## 2026-08-26

Step 2: index keeps all entries; artifactList/matches filter hidden; isHidden + searchQuery.IncludeHidden (commit 8b90570)

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/index.go — filter hidden from public listing/search; isHidden lookup; IncludeHidden query flag


## 2026-08-26

Step 3+4: findPublicArtifact + render-route 404s; manifestPatch.Hidden; hasWriteToken-gated include_hidden + detail exception; SearchDocument.Hidden; full hide/un-hide/token tests (commit 3c4c0e8)

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/artifactapi.go — findPublicArtifact, ErrArtifactHidden, hasWriteToken, manifestPatch.Hidden
- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/search.go — SearchDocument.Hidden
- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/server/server.go — render routes switch to findPublicArtifact; handleThumb/handleArtifactJSON/handleSearch gating

