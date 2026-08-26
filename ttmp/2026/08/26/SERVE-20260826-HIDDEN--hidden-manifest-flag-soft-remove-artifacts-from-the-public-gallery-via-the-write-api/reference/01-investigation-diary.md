---
title: Investigation diary
doc-type: reference
topics: [serve-artifacts, claude-artifacts, diary]
status: draft
intent: long-term
---

# Diary

## Goal

Add a `hidden` manifest flag to `serve-artifacts` so an operator with the write
token can hide (and un-hide) an artifact from the public site — index, search,
and the direct render URL — through the HTTP API, with no `kubectl` and no image
rebuild for the hide/un-hide act itself. Track the work in docmgr ticket
`SERVE-20260826-HIDDEN` with a design doc and this diary.

## Step 1: Data model — `Hidden` on manifest and artifact

Add the `hidden` boolean to the artifact manifest and propagate it onto the
`Artifact` struct during scanning. This is the foundation: nothing serves or
filters on it yet, so the change is behavior-free and easy to review in
isolation. Keeping `Scan`/`FindByName` returning hidden artifacts is the load-
bearing decision that makes un-hide possible later.

### Prompt Context

**User prompt (verbatim):** "do C actually. Create a new docmgr ticket and a concise design doc, then implement step by step. commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill)"

**Assistant interpretation:** Implement Option C from the prior analysis (a `hidden` manifest flag with API-driven hide/un-hide and full public removal), under a new docmgr ticket with a design doc, committing in focused steps and recording a detailed diary.

**Inferred user intent:** Get a productized, reversible soft-hide that removes the specific live artifact (and any other) from the public gallery and its direct URL, manageable with just the write token.

**Commit (code):** e386e93 — "feat(artifacts): add Hidden flag to manifest and artifact model"

### What I did
- Created docmgr ticket `SERVE-20260826-HIDDEN` with a design doc and this diary.
- `pkg/artifacts/manifest.go`: added `Hidden bool json:"hidden"` to `ArtifactManifest` (default false, backward compatible; `DisallowUnknownFields` now accepts `hidden` as a known field).
- `pkg/artifacts/scanner.go`: added `Hidden bool` to `Artifact`; `applyManifest` copies `a.Hidden = m.Hidden`.
- `pkg/artifacts/manifest_test.go`: added `TestManifestHiddenRoundTrips` (WriteManifest→LoadManifest preserves `hidden:true`; a manifest without the field decodes `hidden:false`) and `TestScannerAppliesHiddenFlag` (Scan sets the flag, and `FindByName` still returns a hidden artifact — proving the write API can later un-hide it).
- `gofmt -w` on the three files; `go build ./...` and `go test ./pkg/artifacts/...` green.

### Why
- The manifest is the only per-artifact metadata the server already loads and
  writes, so `hidden` belongs there rather than in a new sidecar or the userdata
  DB (which is per-user favorites/tags/collections, not corpus state).
- Default `false` means zero migration: every existing manifest on the live PVC
  stays visible until an operator explicitly hides it.
- `Scan`/`FindByName` deliberately still return hidden artifacts. If they
  filtered hidden, the manifest PATCH handler (which uses `FindByName` to locate
  the artifact before writing) could not un-hide a hidden artifact through the
  API — you could hide but never recover via the token. So the hidden check is
  pushed to the index and the public read routes, not the scan.

### What worked
- `go test ./pkg/artifacts/...` passed first try; the existing manifest/scanner
  tests already cover the apply/round-trip shape, so the new tests slotted in.

### What didn't work
- First `edit` call put the `applyManifest` change against `scanner.go` by
  mistake; `applyManifest` lives in `manifest.go`. The tool rejected the whole
  atomic edit ("Could not find edits[1]"), so nothing partial was written. I
  split into two single-edit calls against the right files and it applied
  cleanly. Lesson: keep cross-file edits in separate `edit` calls unless every
  `oldText` is in the same file.

### What I learned
- The scanner's `FindByName` does a full `Scan()` then linear-searches by name;
  it is the single lookup the write API uses, so its contract (returns hidden
  artifacts) is what guarantees API recoverability of hidden artifacts.
- `DisallowUnknownFields` means adding a manifest field is a coordinated change:
  old binaries reject `hidden` as unknown. The deploy step (bump image tag) is
  therefore required before any client can rely on `hidden` being accepted by
  the live server.

### What was tricky to build
- The decision of *where* to enforce hidden is the sharp edge. Filtering in
  `Scan` would break un-hide via API; filtering only in the index would leave the
  direct render URL serving the artifact (defeating the user's goal of killing
  that specific URL). The resolution is a split: `Scan`/`FindByName` return all;
  the index filters for listings/search; the public render routes gate via a
  new `findPublicArtifact` helper; the write API bypasses the gate. Documented
  as DR-1/DR-2 in the design doc.

### What warrants a second pair of eyes
- That `applyManifest` copies `Hidden` unconditionally (no "only if set" guard)
  — correct because the zero value `false` is the visible default, but worth
  confirming the intent is "manifest is the source of truth for hidden, full
  stop."
- That nothing else mutates `Artifact.Hidden` anywhere.

### What should be done in the future
- N/A for this step (filtering and routes are the next steps).

### Code review instructions
- Start at `pkg/artifacts/manifest.go` (`ArtifactManifest.Hidden`, `applyManifest`)
  and `pkg/artifacts/scanner.go` (`Artifact.Hidden`).
- Validate: `go test ./pkg/artifacts/...` — `TestManifestHiddenRoundTrips`,
  `TestScannerAppliesHiddenFlag`.

### Technical details
- Manifest JSON shape now includes `"hidden": true|false` (omitted when false by
  Go's `omitempty`-free default — actually plain `bool` always serializes; not
  marked `omitempty`, so it emits `"hidden": false`. That is fine and explicit).
