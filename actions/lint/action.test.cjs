const path = require("node:path");
const test = require("node:test");
const { assertCustomCommand } = require("../../tests/action-test-helpers.cjs");

test("custom lint commands preserve quoting and propagate failure", (t) => {
  assertCustomCommand(path.join(__dirname, "action.yml"), t);
});
