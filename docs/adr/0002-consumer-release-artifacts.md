# ADR 0002 - Consumer release artifacts

- Status: Accepted
- Date: 2026-11-25
- Revised: 2026-11-26

## Context

next-ip needs to validate GoReleaser archives before publication. Rebuilding
with a write token would give build scripts unnecessary privileges and could
produce different binaries. Consumers also need consistent change detection
and recovery when a release stops after creating a tag.

## Decision

Use the same three phases as the Node.js and PHP workflows.

1. `prepare-package-release.yml` plans the tag or verifies a manual tag retry.
   Only `ready` proceeds to publication. The other outcomes are `no-changes`
   and `released`.
2. The `package` option in `continuous-integration.yml` runs the package action
   after enabled checks pass. GoReleaser uses the project's targets and archive
   layout. Packaging may create a local tag and must reject an existing tag
   pointing to a different commit.
3. `release.yml` verifies the artifact ID, workflow run, source commit, planned
   tag and expiry. It rejects snapshots. Only the publication job receives
   `contents: write` and optional environment approval. It delegates release
   notes, assets and recovery to `ci-github-publish`.

## Consequences

Consumers can validate snapshots on pull requests and retry a release with the
same retained archives and checksums. Deleted or expired artifacts require
packaging again. Callers use `needs` to enforce project-specific checks before
publication and keep control of their credentials.

## Decision history

The original decision on 2026-11-25 separated read-only packaging from
publication using `build-release.yml`. The 2026-11-26 revision moved packaging
into CI and shared release planning to avoid duplicating change detection and
tag recovery in each consumer. The artifact verification requirements remain.
