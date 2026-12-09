# Development

Install Node.js from `.node-version`, npm, Go, a C compiler and golangci-lint v2, and Docker.
Node.js and the development-only `yaml` dependency exercise the actual inline
Actions configuration scripts. Lint and test actions use common `prepare-ci-reports` for fresh-file validation,
execution identity and retention. Native parsers and publication live only in common.

```sh
make setup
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

## Coverage

The Node tests execute workflow configuration directly to check matrix selection,
disable switches and invalid input.
Action contract tests live beside each action as `action.test.cjs`, including
[setup](../../actions/setup-go/action.test.cjs),
[lint](../../actions/lint/action.test.cjs) and [test](../../actions/test/action.test.cjs).
They execute the actual Bash and JavaScript from adjacent action metadata to
check quoting, failure propagation, setup preconditions and artifact selection.
`make test` discovers these files and the workflow configuration tests.

In CI, each action's `action.test.cjs` runs in its dedicated
`__test-action-*.yml` workflow, alongside checks for standalone setup, default
commands, failure propagation and retrieval of retained reports.
`__test-workflow-continuous-integration.yml` runs only the workflow configuration
Node tests and calls the public workflow with real fixture versions and checks
disabled behavior. `__checks.yml` calls all these test workflows and exposes all job results automatically.
`__shared-ci.yml` publishes their reports once and checks completion.
The [`ci-github-nodejs` test action](https://github.com/hoverkraft-tech/ci-github-nodejs/tree/main/actions/test)
handles Node setup and dependency caching, installs locked dependencies with
lifecycle scripts disabled, and uses the `node:test` preset with the suite path
from `arguments`. The preset owns native reporters; packages keep only their
ordinary test command. These repositories do not generate action distributions.
These GitHub runner/artifact boundaries cannot be covered by local unit tests.
The fixture is deliberately small; it validates action wiring rather than the
language's arithmetic implementation.

## Documentation

Edit action metadata or workflow header comments, then run `make docs`.
The same CI Dokumentor release as the shared `release-actions.yml` workflow
updates the existing reference sections directly. Never edit generated action
readmes or workflow reference files by hand.
Usage belongs directly in generated action and workflow readmes. Put source
guidance in action descriptions and workflow header comments so `make docs`
preserves it. Contributor procedures belong here.

Documentation generation reads GitHub metadata for repository logos and licensing.
Set `GITHUB_TOKEN` when authentication is required or anonymous API limits are reached.

## Maintenance and releases

External actions and reusable workflows are pinned to full commit SHAs with
the exact matching release tag in an inline comment. Verify each tag resolves
to its pinned commit before changing either value. Dependabot updates actions,
Docker, npm validation dependencies and the language fixture. Renovate updates
embedded tool versions and the Node version file. Release changes use Conventional
Commits and the shared `ci-github-publish` preparation, planning, creation and
documentation workflows. Internal workflow filenames retain the `__` prefix.

Set `CI_BOT_APP_CLIENT_ID` and `CI_BOT_APP_PRIVATE_KEY` for the internal release
and Renovate automation. Enable the CI bot only after repository settings and
branch protection are configured. Release and generated-documentation writes
are gated on the client ID. Public CI needs none of these credentials.

The release automation versions this Actions repository. It does not publish
consumer libraries or application binaries. Configure consumer publishing in
the consumer repository using its registry and release policy.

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

The shared linter uses its bundled Go compiler (`GOTOOLCHAIN=local`) with the
fixture configuration. This keeps its precompiled golangci-lint compatible with
the compiler export format. Dedicated action tests also lint with the project
toolchain and the action's pinned golangci-lint release.

## Reporting boundary

One outer `ci-reports` job publishes all evidence. A separate required `CI complete`
job calls `check-jobs.yml` to check every producer and reporting. Failed native tests
fail the producer, while valid reports can still be published successfully.
Unexpected skips fail the gate. Configure explicitly allowed conditional skips
in the caller; the reporting workflow owns no skip policy.

The Node contract suites execute inline workflow scripts; they retain JUnit results
without requesting an empty JavaScript coverage measurement. The language fixture
collects application coverage on its primary runtime.
