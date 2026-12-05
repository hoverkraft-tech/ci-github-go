GIT_COMMON_DIR := $(shell git rev-parse --path-format=absolute --git-common-dir)

.PHONY: help setup test test-fixture lint-fixture lint lint-fix docs ci

LINTER_IMAGE := ci-github-go-linter:local

help: ## Display commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "%-24s %s\n", $$1, $$2}'

setup: ## Install development and fixture dependencies
	npm ci --ignore-scripts
	cd tests/go-project && go mod download && go mod verify

test: ## Test configuration and action boundaries
	npm test

test-fixture: ## Run the real language fixture
	cd tests/go-project && go test -mod=readonly -race -count=1 ./...

lint-fixture: ## Check the fixture with project tooling
	cd tests/go-project && go mod tidy -diff && golangci-lint run

lint: ## Run the shared Docker linter
	$(call run_linter,)

lint-fix: ## Apply supported formatting fixes
	$(call run_linter,-e FIX_YAML_PRETTIER=true -e FIX_MARKDOWN=true -e FIX_MARKDOWN_PRETTIER=true -e FIX_BIOME_FORMAT=true -e FIX_BIOME_LINT=true)

docs: ## Generate action and workflow references with CI Dokumentor
	docker run --rm --user $(shell id -u):$(shell id -g) -v "$(CURDIR):/workspace" -w /workspace -e GITHUB_TOKEN ghcr.io/hoverkraft-tech/ci-dokumentor/cli:0.6.0 generate --repository github --cicd github-actions --source 'actions/**/action.yml' '.github/actions/**/action.yml' '.github/workflows/[!_]*.yml'

ci: ## Run checks without rewriting source
	$(MAKE) setup
	$(MAKE) test
	$(MAKE) lint-fixture
	$(MAKE) test-fixture
	$(MAKE) lint

define run_linter
	docker build --build-arg UID=$(shell id -u) --build-arg GID=$(shell id -g) --tag $(LINTER_IMAGE) .
	docker run --rm -v "$(GIT_COMMON_DIR):$(GIT_COMMON_DIR):ro" -v "$(CURDIR):$(CURDIR)" -e DEFAULT_WORKSPACE="$(CURDIR)" -e DEFAULT_BRANCH="$$(git rev-parse --abbrev-ref HEAD)" -e RUN_LOCAL=true -e USE_FIND_ALGORITHM=false -e IGNORE_GITIGNORED_FILES=true $(1) $(LINTER_IMAGE)
endef
