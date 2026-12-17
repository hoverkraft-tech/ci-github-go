const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  createWorkspace,
  loadActionStep,
  runActionStep,
} = require("../../tests/action-test-helpers.cjs");
const { runScript } = require("../../tests/github-script.cjs");

const actionFile = path.join(__dirname, "action.yml");
const artifact = loadActionStep(actionFile, "artifact");

function createRepository(t) {
  const directory = createWorkspace(t);
  const env = { GIT_CONFIG_GLOBAL: "/dev/null" };
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: directory,
      encoding: "utf8",
      env: { ...process.env, ...env },
      timeout: 10000,
    }).trim();
  git("init", "--quiet");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--no-gpg-sign",
    "--allow-empty",
    "-m",
    "fixture",
  );
  const sha = git("rev-parse", "HEAD");
  const tag = (value, commit = sha) =>
    runActionStep(actionFile, "tag", directory, {
      ...env,
      RELEASE_TAG: value,
      GITHUB_SHA: commit,
    });
  return { git, sha, tag };
}

function configureArtifact(paths) {
  return runScript(artifact, {
    context: { runId: 42 },
    env: {
      GITHUB_WORKSPACE: "/workspace",
      DIRECTORY: "project",
      PATHS: paths,
      TAG: "v1.2.3",
      GITHUB_RUN_ATTEMPT: "2",
    },
  });
}

describe("package", () => {
  it("leaves snapshots untagged", (t) => {
    // Arrange
    const { git, tag } = createRepository(t);

    // Act
    const snapshot = tag("");

    // Assert
    assert.equal(snapshot.status, 0, snapshot.stderr);
    assert.equal(git("tag", "--list"), "");
  });

  it("allows retries on the same commit and refuses to move the tag", (t) => {
    // Arrange
    const { git, sha, tag } = createRepository(t);

    // Act
    const created = tag("v1.2.3");
    const retry = tag("v1.2.3");
    const conflict = tag("v1.2.3", "different");

    // Assert
    assert.equal(created.status, 0, created.stderr);
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(conflict.status, 1);
    assert.match(conflict.stderr, /different commit/);
    assert.equal(git("rev-parse", "v1.2.3"), sha);
  });

  it("rejects malformed tags before invoking Git", (t) => {
    // Arrange
    const directory = createWorkspace(t);

    // Act
    const result = runActionStep(actionFile, "tag", directory, {
      RELEASE_TAG: "-invalid",
    });

    // Assert
    assert.equal(result.status, 1);
    assert.match(result.stderr, /semantic version/);
  });

  it("binds project archives to the planned tag, run and attempt", async () => {
    // Arrange
    const files = ["dist/*.tar.gz", "dist/checksums.txt"];

    // Act
    const outputs = await configureArtifact(files.join("\n"));

    // Assert
    assert.equal(
      outputs.paths,
      files.map((file) => path.join("/workspace/project", file)).join("\n"),
    );
    assert.match(outputs.name, /^go-release-v1\.2\.3-42-2-/);
  });

  it("rejects missing paths and paths outside the project", async () => {
    // Arrange
    const invalid = ["", "../secret", "/etc/passwd"];

    for (const paths of invalid) {
      // Act
      const result = configureArtifact(paths);

      // Assert
      await assert.rejects(result, /artifact-paths/, paths);
    }
  });
});
