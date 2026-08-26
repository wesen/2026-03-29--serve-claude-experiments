# Changelog

## 2026-08-26

- Initial workspace created


## 2026-08-26

Step 1: add Hidden flag to ArtifactManifest and Artifact; applyManifest copies it. Scan/FindByName still return hidden artifacts (commit e386e93)

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/manifest.go — Hidden field on ArtifactManifest + applyManifest copies it
- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/pkg/artifacts/scanner.go — Artifact.Hidden populated from manifest

