# Development

Install Node.js from `.node-version`, npm, Go, a C compiler and golangci-lint v2, and Docker.
Node.js and the development-only `yaml` dependency exercise the actual inline
Actions configuration scripts. Lint and test actions use common `prepare-ci-reports` for fresh-file validation,
execution identity and retention. Native parsers and publication live only in common.

```sh
make setup
make deps-audit
make test
make lint-fixture
make test-fixture
make lint
```

Use a private disk-backed temporary directory or the managed scratch wrapper
for local tests. Keep caches under ignored `.cache/` and clean disposable files
after use. `make ci` runs checks without automatically fixing source.

## Dev container

Open the repository with Visual Studio Code's "Dev Containers: Reopen in Container" command
or create a GitHub Codespace. The [configuration](../../.devcontainer/devcontainer.json)
provides Node.js, Go, a C compiler and golangci-lint, GitHub CLI with `gh act`,
and Docker-in-Docker for `make lint` and `make docs`.
Nested Docker requires a host that supports privileged containers.

The container runs development commands as `vscode` and waits for `make setup`
to install dependencies before attaching. Run `make ci` in its terminal to execute
the repository checks. The Go feature installs the compiler, golangci-lint and
editor language tools.

The container uses the Microsoft Debian base image directly and installs tools
through Dev Container features. Dependabot maintains the features and their
[lockfile](../../.devcontainer/devcontainer-lock.json). Feature defaults select
tool versions when rebuilding. Rebuild after changing the configuration or lockfile.

## Testing

The [CI matrix](../../.github/workflows/__checks.yml) calls
[Node.js CI](https://github.com/hoverkraft-tech/ci-github-nodejs/blob/5.0.1/.github/workflows/continuous-integration.md)
once per test package. Each package installs its own dependencies and tests
the scripts its action or workflow runs. Release tests use
sample events and artifact metadata so they can run without publishing.

Action tests live next to their metadata in `action.test.cjs`. The
`tests/workflows` package runs a separate suite for each public workflow.

- [Continuous integration](../../tests/workflows/continuous-integration.test.cjs) checks the version matrix, defaults and invalid inputs.
- [Release preparation](../../tests/workflows/prepare-package-release.test.cjs) checks triggers, release status and tag recovery.
- [Release publication](../../tests/workflows/release.test.cjs) checks artifact provenance and rejects untrusted events.

Run `make test` for all script suites or `make test-fixture` for Go.
To work on one suite, use its directory from the matrix.

```sh
npm --prefix actions/package ci --ignore-scripts
npm --prefix actions/package test
npm --prefix actions/package run test:watch
```

Common's linter scans GitHub Actions with CodeQL. The first Node.js matrix job
runs JavaScript CodeQL and repository-wide dependency review. Go CI scans Go
once for the fixture matrix. Local `make ci` includes `make deps-audit` for all
npm lockfiles. The Go fixture has its own dependency audit in CI.

Each `__test-action-*.yml` workflow exercises one action on a GitHub runner.
The lint and test workflows use the returned IDs to download and check both
the native files and Common's report. The package workflow tests each preset
against a local prerelease tag, verifies the five checksums and runs the
downloaded Linux executable.

`__test-workflow-continuous-integration.yml` runs the Go matrix. A separate
job consumes its build and snapshot artifacts by ID, as a caller would.
It also verifies that disabling checks leaves both outputs empty.

Super-Linter uses the image's bundled Go compiler and default golangci-lint rules.
`make lint-fixture` and the lint action check Go formatting, module tidiness
and the fixture's [golangci-lint rules](../../tests/go-project/.golangci.yml).

## Documentation

Edit action metadata or workflow header comments, then run `make docs`.
CI Dokumentor refreshes the marked sections of `README.md` and the action and
public workflow guides. It reads the Overview from the repository's About
description. Set `GITHUB_TOKEN` when authentication is required or anonymous
API limits are reached.

Keep manual content outside the markers in `README.md`. Never edit generated guides
by hand. Put usage instructions in action descriptions and workflow header
comments so `make docs` preserves them. Contributor procedures belong here.

## Maintenance and releases

External actions and reusable workflows are pinned to full commit SHAs with
the exact matching release tag in an inline comment. Verify each tag resolves
to its pinned commit before changing either value. Dependabot updates actions,
Docker, npm validation dependencies and the language fixture. Renovate updates
embedded tool versions and the Node version file. Release changes use Conventional
Commits and the shared `ci-github-publish` preparation, planning, creation and
documentation workflows. Internal workflow filenames retain the `__` prefix.

Main CI runs on pushes to main, tags and manual dispatches. The weekly release
runs the same checks before planning a release. The release and Renovate jobs
require the organization's variable `CI_BOT_APP_CLIENT_ID` and secret
`CI_BOT_APP_PRIVATE_KEY`. Public workflows need neither credential.

The internal release automation versions this Actions repository. Consumer releases
use `prepare-package-release.yml`, `continuous-integration.yml` with packaging enabled,
and `release.yml`. Preparation returns `ready`, `no-changes` or `released`; only
`ready` continues. The package action selects the project's GoReleaser file or
a [shared preset](../../actions/package/presets). Pass the prepared tag as
`package` or include it as `tag` in the [package options](../../.github/workflows/continuous-integration.md#distribution-packages).
Publication consumes the validated artifact without rebuilding.

To check a preset locally, run the command below from the fixture directory.
Use the GoReleaser version pinned in the [package action](../../actions/package/action.yml).
Set `GO_MAIN` to the command directory and substitute `binary.yml` to test
standalone downloads.

```sh
GO_MAIN=. goreleaser release --snapshot --clean --skip=publish --config ../../actions/package/presets/archive.yml
```

Check `dist/artifacts.json` when updating GoReleaser. An intermediate binary
and a standalone download can share a path. Only the latter has
`extra.Format` set to `binary`. Its release name must match the checksums.

## Branding

The SVG assets derive from the supplied Hoverkraft project artwork. Outlined
wordmarks and language marks preserve the supplied shapes without requiring fonts.
`.github/logo.svg` contains the compact badge. `.github/social-preview.svg` places
the full badge and wordmark on a white 1280 x 640 canvas; export it at those exact
dimensions to regenerate `.github/social-preview.png` and inspect the result.

Duplication checks include every repository source and reference file. Inline
markers cover repeated generated API sections and repository boilerplate in
the references. Action metadata marks only repeated setup and reporting
paragraphs; unique overview text and examples remain checked. The generator
preserves these markers, and all Markdown sections still receive formatting and
Markdown validation.

## Reporting boundary

One outer `publish-ci-reports` job publishes all evidence. A separate required `CI complete`
job calls `check-jobs.yml` to check every producer and reporting. Failed native tests
fail the producer, while valid reports can still be published successfully.
Unexpected skips fail the gate. Configure explicitly allowed conditional skips
in the caller; the reporting workflow owns no skip policy.

All Node.js suites report test results. The package suite also collects coverage
for [GoReleaser staging](../../actions/package/src). The composite action loads the
same module through `github.action_path`. Bash and inline workflow tests report
results only. The language fixture collects application coverage on its primary runtime.

## Writing tests

Keep each private `package.json` and `package-lock.json` next to its suite.
Link `.node-version` to the repository's version file. Add the directory to
the `continuous-integration` matrix. Set `coverage: true` on entries that test
JavaScript source files. Make discovers packages under `actions/*` and `tests/*`.

Group script tests with `node:test` using `describe` and `it`. Mark the
`// Arrange`, `// Act` and `// Assert` sections. Run the scripts from the
component's YAML and check observable results, including the reason for
expected failures. Use `t.after` to remove temporary workspaces.

Use `Arrange -`, `Act -` and `Assert -` step names in the dedicated action
workflows. Verify observable outputs and expected failures. Run necessary
`Cleanup -` steps even when assertions fail. Register each workflow as a
named `test-action-*` or `test-workflow-*` job in `__checks.yml`. Reuse
Common's download action for artifact checks. Reserve cross-job tests for
outputs that other jobs consume.
