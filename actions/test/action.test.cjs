const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  assertCustomCommand,
  createWorkspace,
  runActionStep,
} = require("../../tests/action-test-helpers.cjs");

const actionFile = path.join(__dirname, "action.yml");

describe("test", () => {
  it("preserves quoting and propagates custom command failures", (t) => {
    assertCustomCommand(actionFile, t);
  });

  for (const option of ["RACE", "COVERAGE"]) {
    it(`rejects a non-boolean ${option.toLowerCase()} option`, (t) => {
      // Arrange
      const directory = createWorkspace(t);

      // Act
      const result = runActionStep(actionFile, "validate", directory, {
        COVERAGE: "true",
        RACE: "true",
        [option]: "wrong",
      });

      // Assert
      assert.equal(result.status, 1);
      assert.match(
        result.stderr,
        new RegExp(`${option.toLowerCase()} must be true or false`),
      );
    });
  }

  for (const coverage of ["true", "false"]) {
    it(`writes fresh reports with coverage set to ${coverage}`, (t) => {
      // Arrange
      const directory = createWorkspace(t);
      const log = path.join(directory, "arguments.json");
      fs.writeFileSync(
        path.join(directory, "go"),
        `#!/usr/bin/env node\nrequire("node:fs").writeFileSync(process.env.ARGUMENT_LOG,JSON.stringify(process.argv.slice(2)));\n`,
        { mode: 0o700 },
      );

      // Act
      const result = runActionStep(actionFile, "run", directory, {
        COMMAND: "",
        RACE: "true",
        GOTESTSUM_VERSION: "v1.13.0",
        CI_TEST_COVERAGE: coverage,
        CI_REPORTS_DIR: path.join(directory, "fresh reports"),
        PATH: `${directory}:${process.env.PATH}`,
        ARGUMENT_LOG: log,
      });

      // Assert
      assert.equal(result.status, 0, result.stderr);
      const args = JSON.parse(fs.readFileSync(log, "utf8"));
      assert.ok(
        args.includes(`--junitfile=${directory}/fresh reports/junit.xml`),
      );
      assert.equal(
        args.includes(`-coverprofile=${directory}/fresh reports/coverage.out`),
        coverage === "true",
      );
      assert.equal(args.includes("-covermode=atomic"), coverage === "true");
      assert.ok(args.includes("-race"));
    });
  }
});
