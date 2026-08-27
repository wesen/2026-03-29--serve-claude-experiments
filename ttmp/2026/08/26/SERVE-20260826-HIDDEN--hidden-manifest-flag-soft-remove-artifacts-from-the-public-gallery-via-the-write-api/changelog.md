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


## 2026-08-26

Step 5: full go test ./... green (deploy gate)


## 2026-08-26

Step 6: pushed main -> CI built+pushed sha-f516dd5 -> GitOps PR #320 merged (74bc2fc) -> Argo synced -> pod rolled out on sha-f516dd5

### Related Files

- /home/manuel/code/wesen/2026-03-27--hetzner-k3s/gitops/kustomize/artifacts/deployment.yaml — image bumped sha-dcd33fe -> sha-f516dd5 via GitOps PR #320


## 2026-08-26

Step 7: hid live foo-schedule via PATCH hidden:true with write token; verified URL 404, absent from public list, include_hidden token-gated, recoverable; gallery total 568 -> 567


## 2026-08-26

Step 8: hide/unhide CLI verbs (WriterCommand, PATCH manifest hidden) + operator runbook help page (hiding-artifacts.md); CLI tests added; live smoke green

### Related Files

- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/cmd/serve-artifacts/cmds/artifact.go — ArtifactHideCommand + hide/unhide verbs + registration
- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/cmd/serve-artifacts/cmds/hide_test.go — CLI tests for hide/unhide body, token, escaping
- /home/manuel/code/wesen/2026-03-29--serve-claude-experiments/cmd/serve-artifacts/doc/hiding-artifacts.md — operator runbook help page

