const path = require("node:path");
const { describe, it } = require("node:test");
const { assertCustomCommand } = require("../../tests/action-test-helpers.cjs");

describe("lint", () => {
  it("preserves quoting and propagates custom command failures", (t) => {
    assertCustomCommand(path.join(__dirname, "action.yml"), t);
  });
});
