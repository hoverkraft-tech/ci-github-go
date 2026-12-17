const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function loadActionStep(actionFile, id) {
  const { parse } = createRequire(actionFile)("yaml");
  const action = parse(fs.readFileSync(actionFile, "utf8"));
  return action.runs.steps.find((step) => step.id === id);
}

function createWorkspace(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ci-actions-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function runActionStep(actionFile, id, directory, env) {
  return spawnSync(
    "bash",
    [
      "--noprofile",
      "--norc",
      "-e",
      "-u",
      "-o",
      "pipefail",
      "-c",
      loadActionStep(actionFile, id).run,
    ],
    {
      cwd: directory,
      env: { ...process.env, ...env },
      encoding: "utf8",
      timeout: 10000,
    },
  );
}

function assertCustomCommand(actionFile, t) {
  // Arrange
  const directory = createWorkspace(t);
  const output = path.join(directory, "command output.txt");

  // Act
  const result = runActionStep(actionFile, "run", directory, {
    COMMAND: 'printf "%s" "$VALUE" > "$OUTPUT"\nexit 17',
    OUTPUT: output,
    VALUE: 'quotes " and $(not-executed)',
  });
  const blank = runActionStep(actionFile, "run", directory, { COMMAND: "   " });

  // Assert
  assert.equal(result.status, 17, result.stderr);
  assert.equal(blank.status, 1);
  assert.match(blank.stderr, /only whitespace/);
  assert.equal(fs.readFileSync(output, "utf8"), 'quotes " and $(not-executed)');
}

module.exports = {
  assertCustomCommand,
  createWorkspace,
  loadActionStep,
  runActionStep,
};
