const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  createWorkspace,
  runActionStep,
} = require("../../tests/action-test-helpers.cjs");

const actionFile = path.join(__dirname, "action.yml");

describe("setup-go", () => {
  for (const [description, manifest, install, error] of [
    ["rejects a missing manifest", false, "false", /Missing go.mod/],
    [
      "validates the install option before the manifest",
      false,
      "invalid",
      /install-dependencies/,
    ],
    ["allows setup without installation", true, "false", null],
    [
      "rejects a non-boolean install option",
      true,
      "invalid",
      /install-dependencies/,
    ],
  ]) {
    it(description, (t) => {
      // Arrange
      const directory = createWorkspace(t);
      if (manifest) fs.writeFileSync(path.join(directory, "go.mod"), "");

      // Act
      const result = runActionStep(actionFile, "validate", directory, {
        INSTALL_DEPENDENCIES: install,
      });

      // Assert
      assert.equal(result.status, error ? 1 : 0, result.stderr);
      if (error) assert.match(result.stderr, error);
    });
  }
});
