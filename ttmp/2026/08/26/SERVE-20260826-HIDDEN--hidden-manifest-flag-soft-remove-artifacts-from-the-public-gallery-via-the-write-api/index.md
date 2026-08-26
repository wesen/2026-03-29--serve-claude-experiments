---
Title: 'Hidden manifest flag: soft-remove artifacts from the public gallery via the write API'
Ticket: SERVE-20260826-HIDDEN
Status: active
Topics:
    - serve-artifacts
    - claude-artifacts
    - http-api
    - auth
    - backend
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://pkg/server/artifactapi.go
      Note: findPublicArtifact + manifestPatch.Hidden land here (Step 3)
    - Path: repo://pkg/server/index.go
      Note: Index keeps all entries; public methods will filter hidden (Step 2)
    - Path: repo://pkg/server/server.go
      Note: render routes switch to findPublicArtifact (Step 3)
ExternalSources: []
Summary: ""
LastUpdated: 2026-08-26T18:35:14.660582658-04:00
WhatFor: ""
WhenToUse: ""
---


# Hidden manifest flag: soft-remove artifacts from the public gallery via the write API

## Overview

<!-- Provide a brief overview of the ticket, its goals, and current status -->

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- serve-artifacts
- claude-artifacts
- http-api
- auth
- backend

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Structure

- design/ - Architecture and design documents
- reference/ - Prompt packs, API contracts, context summaries
- playbooks/ - Command sequences and test procedures
- scripts/ - Temporary code and tooling
- various/ - Working notes and research
- archive/ - Deprecated or reference-only artifacts
