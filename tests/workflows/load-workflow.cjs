const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { parse } = require("yaml");

function loadWorkflow(name) {
  const file = join(__dirname, "../../.github/workflows", `${name}.yml`);
  return parse(readFileSync(file, "utf8"));
}

module.exports = { loadWorkflow };
