const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  createWorkspace,
  runActionStep,
} = require("../../tests/action-test-helpers.cjs");
const { ReleaseArtifacts } = require("./src/ReleaseArtifacts.cjs");

const actionFile = path.join(__dirname, "action.yml");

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

function selectConfig(directory, main = "") {
  return runActionStep(actionFile, "config", directory, {
    GITHUB_ACTION_PATH: __dirname,
    GITHUB_OUTPUT: path.join(directory, "outputs"),
    MAIN: main,
    PRESET: "",
  });
}

function stage(directory, files, project = "project") {
  return ReleaseArtifacts.stage({
    workspace: directory,
    tempDirectory: directory,
    directory: project,
    artifacts: files,
    tag: "v1.2.3",
    runId: 42,
    attempt: "2",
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

  it("uses the project configuration without requiring a single command", (t) => {
    // Arrange
    const directory = createWorkspace(t);
    fs.writeFileSync(path.join(directory, ".goreleaser.yaml"), "version: 2");

    // Act
    const result = selectConfig(directory);

    // Assert
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      fs.readFileSync(path.join(directory, "outputs"), "utf8"),
      /config=\.goreleaser\.yaml/,
    );
  });

  it("detects one command and requires a selection when another is added", (t) => {
    // Arrange
    const directory = createWorkspace(t);
    const outputs = path.join(directory, "outputs");
    fs.writeFileSync(
      path.join(directory, "go.mod"),
      "module example.com/fixture\n",
    );
    const addCommand = (name) => {
      const command = path.join(directory, "cmd", name);
      fs.mkdirSync(command, { recursive: true });
      fs.writeFileSync(
        path.join(command, "main.go"),
        "package main\nfunc main() {}\n",
      );
    };

    // Act
    addCommand("client");
    const automatic = selectConfig(directory);
    const detected = fs.readFileSync(outputs, "utf8");
    addCommand("helper");
    const ambiguous = selectConfig(directory);
    const selected = selectConfig(directory, "./cmd/helper");

    // Assert
    assert.equal(automatic.status, 0, automatic.stderr);
    assert.match(detected, /presets\/archive\.yml/);
    assert.match(detected, /main=\.\/cmd\/client/);
    assert.notEqual(ambiguous.status, 0);
    assert.match(ambiguous.stderr, /one Go command/);
    assert.equal(selected.status, 0, selected.stderr);
    assert.match(fs.readFileSync(outputs, "utf8"), /main=\.\/cmd\/helper/);
  });

  it("stages only final files under their release names for this run", (t) => {
    // Arrange
    const directory = createWorkspace(t);
    const project = path.join(directory, "project");
    fs.mkdirSync(project);
    const files = [
      { type: "Metadata", path: "meta.json", name: "meta.json" },
      { type: "Binary", path: "client", name: "client" },
      {
        type: "Binary",
        path: "client",
        name: "client_linux",
        extra: { Format: "binary" },
      },
      { type: "Archive", path: "app.zip", name: "app.zip" },
      { type: "Checksum", path: "hashes.txt", name: "hashes.txt" },
    ];
    for (const file of files)
      fs.writeFileSync(path.join(project, file.path), file.path);

    // Act
    const outputs = stage(directory, files);

    // Assert
    assert.deepEqual(fs.readdirSync(outputs.path).sort(), [
      "app.zip",
      "client_linux",
      "hashes.txt",
    ]);
    assert.equal(
      fs.readFileSync(path.join(outputs.path, "client_linux"), "utf8"),
      "client",
    );
    assert.match(outputs.name, /^go-release-v1\.2\.3-42-2-/);
  });

  it("rejects a project linked outside the workspace", (t) => {
    // Arrange
    const workspace = createWorkspace(t);
    const archive = { type: "Archive", name: "app.zip", path: "app.zip" };
    fs.symlinkSync("..", path.join(workspace, "linked"));

    // Act
    const run = () => stage(workspace, [archive], "linked");

    // Assert
    assert.throws(run, /Project outside workspace/);
  });

  it("rejects incomplete, escaping and colliding release files", (t) => {
    // Arrange
    const directory = createWorkspace(t);
    const project = path.join(directory, "project");
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, "app.zip"), "zip");
    fs.symlinkSync(directory, path.join(project, "outside"));
    const archive = { type: "Archive", path: "app.zip", name: "app.zip" };

    for (const [files, reason] of [
      [[{ type: "Checksum" }], /no archives or binaries/i],
      [[{ ...archive, name: "../app.zip" }], /name/],
      [[{ ...archive, path: "outside" }], /project/],
      [[{ ...archive, path: "missing" }], /ENOENT/],
      [[archive, archive], /EEXIST/],
    ]) {
      // Act
      const run = () => stage(directory, files);

      // Assert
      assert.throws(run, reason);
    }
  });
});
