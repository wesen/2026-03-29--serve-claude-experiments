# Tasks

## TODO

- [x] 1. Data model: `Hidden` on `ArtifactManifest` + `Artifact`, `applyManifest` copies it
- [x] 2. Index: keep-all + filter in `artifactList`/`matches`, add `isHidden`, `searchQuery.IncludeHidden`
- [x] 3. API + routes: `manifestPatch.Hidden`; `findPublicArtifact` + render-route switches; `handleThumb`/`handleArtifactJSON` token exceptions; `include_hidden` on search; `SearchDocument.Hidden`
- [x] 4. Tests: hide via push + PATCH; 404 on every render route; un-hide; `include_hidden` requires token; detail visible with token
- [x] 5. `go test ./...` green
- [x] 6. Build image, bump tag in hetzner-k3s `gitops/kustomize/artifacts/deployment.yaml`, Argo auto-sync
- [x] 7. Smoke against live `https://artifacts.yolo.scapegoat.dev` for `foo-schedule`
- [x] hide/unhide CLI verbs + operator runbook help page <!-- t:05mq -->
