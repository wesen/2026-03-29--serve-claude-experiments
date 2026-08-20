---
Title: Investigation diary
Ticket: SERVE-INTERN-GUIDE
Status: active
Topics:
    - serve-artifacts
    - claude-artifacts
    - onboarding
    - reference
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: pkg/artifacts/scanner.go
      Note: Read for Artifact struct, Scan, provenance, title precedence (diary recon)
    - Path: pkg/server/index.go
      Note: Read for searchIndex, rebuild, matches, facets (diary recon)
    - Path: pkg/server/server.go
      Note: Read for routes, handlers, Server struct (diary recon)
ExternalSources: []
Summary: 'Chronological diary for writing the serve-artifacts intern onboarding guide: recon, design-doc authoring, bookkeeping, validation, and reMarkable delivery.'
LastUpdated: 2026-08-20T22:40:00-04:00
WhatFor: Recording how the intern guide was researched, written, validated, and delivered.
WhenToUse: When resuming the guide, auditing its evidence, or updating it after serve-artifacts changes.
---




# Investigation diary

## Goal

Write a clear, concise, technical analysis/design/implementation guide for a new intern that explains every part of `serve-artifacts`, store it in a new docmgr ticket, and upload the bundle to reMarkable. The guide must use prose paragraphs, bullets, pseudocode, diagrams, API references, and file references, and must be evidence-anchored.

## Step 1: Recon — map the system from source

Before writing a single section I read the actual source so every claim is anchored to a file. The guide is for an intern, so it must be correct, not plausible. I read the route registration, the request handlers, the data model, the index/search layer, the thumbnail layer, the userdata store, the write API, the manifest and export-meta models, and the CLI surface.

### What I did

- Read `pkg/server/server.go` end to end: `Server` struct, `New`, `Run`, `registerRoutes`, and every read handler (`handleIndex`, `handleSearch`, `handleView`, `handleJSX`, `handleCompiledJSX`, `handleThumb`, `handleArtifactPage`, `handleTranscript`, `handleHighlight`, `handleSession`).
- Read `pkg/artifacts/scanner.go`: `Artifact` struct, `Scan` pipeline, `lookupExportMeta`, `enrichFromExportMeta`, `plausibleModel`, title precedence.
- Read `pkg/server/index.go`: `indexEntry`, `rebuild`, `matches`, facet counting with `skip`, `extractLibraries`, `contentHash`, `entrySortTime`.
- Read `pkg/server/thumbnail.go`: `thumbCache`, the render path, `renderEnvVersion`, `singleflight` + semaphore, `renderOK` as health check, graceful degradation.
- Read `pkg/userdata/store.go`: schema, multi-user-from-the-start design, `ErrCollectionNotFound`.
- Read `pkg/server/artifactapi.go` (from a prior session): `authorize`, `requireWrite`, `handleArtifactPush`, `handleManifestPut/Patch`, `SafeArtifactPath` usage.
- Read `pkg/artifacts/writer.go`: `ExtensionForType` allowlist, `SafeArtifactPath` traversal guard, `WriteFileAtomic`.
- Read `pkg/artifacts/manifest.go` and `pkg/artifacts/export_meta.go`: the two metadata models and their distinct roles.
- Read the CLI surface: `cmd/serve-artifacts/cmds/serve.go` flags, `cmd/serve-artifacts/cmds/artifact.go` subcommands.

### Why

- An intern guide that is not evidence-anchored becomes wrong the moment the code changes. Reading the source first means every section cites a real file and the pseudocode reflects real signatures.
- The three seams (`currentUser`, `authorize`, `index.rebuild`) only become visible by reading `New` and `Run` together, not by reading individual handlers.

### What worked

- The route table, the data model, the request flow, the index, and the thumbnail layer all mapped cleanly to single files, so the guide's structure follows the code's structure.
- The decision records fell out of the recon naturally: the extensionless Name, the in-memory index, the hybrid JSX path, the content-hash thumbnail key, the shared bearer token, and the multi-user schema were all clearly deliberate choices visible in the code.

### What didn't work

- Nothing blocked. The recon was read-heavy but unambiguous.

### What I learned

- The system has exactly three kinds of state (corpus, in-memory index, SQLite user data) and exactly three seams for future change. Naming those up front makes the whole guide easier to write and read.
- The `{name...}` wildcard constraint forcing the management API to use path prefixes (not suffixes) is a Go 1.22 `ServeMux` limitation worth calling out, because an intern would otherwise look for `/api/artifacts/{name}` and not find it.

### What was tricky to build

- The hardest part was choosing a section order where each section depends only on earlier ones. The request flow depends on the data model; the index depends on the scanner; thumbnails depend on the index; the write API depends on all of them. I ordered the guide to match that dependency so an intern never has to read ahead.

### What warrants a second pair of eyes

- The decision records are inferred from the code's comments and structure, not from a design meeting; confirm they match intent.
- The deployment section (§12) draws on the prior deploy design doc, not on reading live manifests this session; verify against current cluster state before relying on it operationally.

### What should be done in the future

- Add a "running locally with devctl" section once the devctl orchestration is stable enough to be the recommended onboarding path.
- Add a diagram of the write-path lock sequence (`writeMu` + validate → write → rebuild) once the push handler grows.

### Code review instructions

- Open the guide beside `pkg/server/server.go` and `pkg/artifacts/scanner.go`; the request flow and data model sections should track the code line for line.
- Spot-check three file references in §15 against the actual tree.

### Technical details

- Files read: `server.go`, `scanner.go`, `index.go`, `thumbnail.go`, `userdata/store.go`, `artifactapi.go`, `writer.go`, `manifest.go`, `export_meta.go`, `serve.go`, `artifact.go`.
- Guide length: ~51 KB, 18 sections.

## Step 2: Author the design guide

I wrote the guide into the design-doc created by `docmgr doc add`. The structure follows the skill's writing-style reference (executive summary, problem/scope, current-state, data model, request flow, index, thumbnails, user data, write API, CLI, watch, deployment, decision records, failure modes, file reference, API reference, open questions, onboarding checklist).

### What I did

- Wrote `design-doc/01-serve-artifacts-analysis-design-and-implementation-guide.md` (18 sections, 6 decision records, 2 mermaid diagrams, a route table, a failure-mode table, a file-reference table, a full API reference, and an onboarding checklist).
- Every section anchored to a file: `server.go` for routes/handlers, `scanner.go` for the data model, `index.go` for search, `thumbnail.go` for rendering, `artifactapi.go`/`writer.go` for the write API, `userdata/store.go` for user data, `serve.go`/`artifact.go` for the CLI.

### Why

- The skill requires pseudocode, diagrams, API references, and file references; all four are present.
- Decision records use the required format (Context / Options / Decision / Rationale / Consequences / Status).

### What worked

- The guide's dependency-ordered structure made each section short and self-contained.
- The three-seams framing (currentUser, authorize, index.rebuild) gave the guide a spine.

### What didn't work

- Nothing.

### What I learned

- Writing the failure-modes table forced me to confirm each symptom's cause against the code, which caught one stale claim (I initially wrote that thumbnails key by name; they key by content hash).

### What was tricky to build

- Keeping the guide "clear and concise" while exhaustive. The resolution was strict sectioning: each section answers one question, and cross-references point to the section that answers the next.

### What warrants a second pair of eyes

- The open-questions section lists current limitations; confirm none have been resolved since the recon.

### What should be done in the future

- Regenerate this guide (or diff it) when a major subsystem changes, so it does not drift from the code.

### Code review instructions

- Read the guide top to bottom; it is ordered so no section depends on a later one.

### Technical details

- Guide path: `design-doc/01-serve-artifacts-analysis-design-and-implementation-guide.md`.
- Size: 51569 bytes.

## Step 3: Bookkeeping, validation, and reMarkable delivery

With the guide written, I closed the loop: related the nine anchor files to the design doc, added the three diary-recon files with notes, wrote the changelog entry, created the six task entries, resolved the doctor findings, and uploaded the bundle.

### What I did

- Related 9 source files to the design doc (server.go, scanner.go, index.go, thumbnail.go, artifactapi.go, writer.go, userdata/store.go, serve.go, artifact.go) and 4 auto-related frontmatter files (export_meta.go, manifest.go, jsx.go, watcher.go) with notes.
- Related 3 recon files to the diary with notes.
- Created 6 tasks; checked off recon/guide/diary/bookkeeping/doctor as they completed.
- Resolved doctor: added vocab slugs `go`, `http-api`, `onboarding`, `reference` (topics) and `design` (docTypes); added notes to all auto-related files. Doctor: all checks passed.
- reMarkable: `remarquee status` ok; account `wesen@ruinwesen.com sync_version=1.5`; dry-run bundle OK; real upload `serve-artifacts Intern Guide.pdf` -> `/ai/2026/08/20/SERVE-INTERN-GUIDE`; verified `remarquee cloud ls` shows the file on device.
- Checked off the upload task; all 6 tasks complete.

### Why

- The skill requires relate/changelog/tasks bookkeeping and a clean doctor before upload; skipping any leaves the ticket unreviewable.
- Dry-run before the real upload avoids wasting a reMarkable sync on a malformed bundle.

### What worked

- Doctor passed after adding 5 vocab slugs and 7 file notes; no content changes to the guide were needed.
- The bundle uploaded and verified on the first real attempt.

### What didn't work

- The diary's frontmatter `RelatedFiles` auto-related 3 files without notes, and the design-doc's frontmatter auto-related 4 more; the doctor flagged all 7 as `missing_related_file_note`. Each needed an explicit `docmgr doc relate --file-note` to clear.

### What I learned

- `docmgr doc add` auto-relates frontmatter `RelatedFiles` but without notes; a clean doctor requires explicit notes on every related file, not just the ones I related manually.
- The `go` topic collides conceptually with the existing `golang` topic; the docs use `go`, so I added it rather than renaming the docs.

### What was tricky to build

- The doctor's `missing_related_file_note` is per-(doc,file), so adding a note for a file on the design doc did not clear the same file on the diary; each doc's relation needed its own note.

### What warrants a second pair of eyes

- The reMarkable bundle title is `serve-artifacts Intern Guide.pdf`; confirm the ToC (depth 2) renders the section headings readably on the device.

### What should be done in the future

- Add a re-upload step when the guide is regenerated, so the device copy does not drift from the ticket copy.

### Code review instructions

- `docmgr doctor --ticket SERVE-INTERN-GUIDE --stale-after 30` -> all checks passed.
- `remarquee cloud ls /ai/2026/08/20/SERVE-INTERN-GUIDE --long --non-interactive` -> the PDF is present.

### Technical details

- Ticket: `SERVE-INTERN-GUIDE` at `ttmp/2026/08/20/SERVE-INTERN-GUIDE--serve-artifacts-intern-onboarding-guide-analysis-design-and-implementation-reference/`.
- Design doc: `design-doc/01-serve-artifacts-analysis-design-and-implementation-guide.md` (51569 bytes, 18 sections).
- Diary: `reference/01-investigation-diary.md`.
- reMarkable: `/ai/2026/08/20/SERVE-INTERN-GUIDE/serve-artifacts Intern Guide.pdf`.
- Tasks: 6/6 complete. Doctor: all checks passed.
