const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { runScript } = require("../github-script.cjs");
const { loadWorkflow } = require("./load-workflow.cjs");

const workflow = loadWorkflow("continuous-integration");
const config = workflow.jobs.configuration.steps.find(
  (step) => step.id === "config",
);
const inputs = workflow.on.workflow_call.inputs;
const defaultEnv = Object.fromEntries(
  Object.entries(config.env).map(([key, value]) => {
    const input = value.match(/inputs[.]([a-z-]+)/)[1];
    return [key, inputs[input].default];
  }),
);

function configure(env = {}) {
  return runScript(config, { env: { ...defaultEnv, ...env } });
}

describe("continuous-integration.yml", () => {
  it("detects the project version by default and selects the highest explicit version", async () => {
    // Arrange
    const versions = ["1.27", "1.26"];

    // Act
    const automatic = await configure();
    const explicit = await configure({ VERSIONS: JSON.stringify(versions) });

    // Assert
    assert.deepEqual(automatic.versions, [""]);
    assert.equal(automatic["primary-version"], "");
    assert.deepEqual(explicit.versions, versions);
    assert.equal(explicit["primary-version"], "1.27");
  });

  it("rejects ambiguous or unbounded version matrices", async () => {
    // Arrange
    const oversized = Array.from({ length: 21 }, (_, index) => `1.${index}`);
    const invalid = [
      '["", "1.27"]',
      "[]",
      '["1.2", "1.2"]',
      "[1.2]",
      '["latest"]',
      "{}",
      "broken",
      JSON.stringify(oversized),
    ];

    for (const value of invalid) {
      // Act
      const result = configure({ VERSIONS: value });

      // Assert
      await assert.rejects(result, /versions|JSON/, value);
    }
  });

  it("supports disabling lint and tests independently", async () => {
    // Arrange
    const disabled = ["", "false", "null"];

    for (const value of disabled) {
      // Act
      const noLint = await configure({ LINT: value });
      const noTests = await configure({ TEST: value });

      // Assert
      assert.equal(noLint.lint, "null");
      assert.ok(JSON.parse(noLint.test));
      assert.equal(noTests.test, "null");
      assert.ok(JSON.parse(noTests.lint));
    }
  });

  it("preserves multiline commands and explicit test options", async () => {
    // Arrange
    const test = {
      command: 'printf "%s\n" "$VALUE"\nexit 17',
      coverage: false,
      race: false,
    };

    // Act
    const result = await configure({
      TEST: JSON.stringify(test),
      LINT: "make lint",
    });

    // Assert
    assert.deepEqual(JSON.parse(result.test), test);
    assert.equal(JSON.parse(result.lint).command, "make lint");
  });

  describe("CodeQL configuration", () => {
    it("scans Go by default, including when only a config file is given", async () => {
      // Arrange
      const settings = { "config-file": ".github/codeql/config.yml" };

      // Act
      const defaults = await configure();
      const custom = await configure({ CODE_QL: JSON.stringify(settings) });

      // Assert
      assert.equal(JSON.parse(defaults["code-ql"]).languages, "go");
      assert.deepEqual(JSON.parse(custom["code-ql"]), {
        languages: "go",
        ...settings,
      });
    });

    it("accepts a language override and an explicit opt-out", async () => {
      // Arrange
      const languages = "go,actions";

      // Act
      const override = await configure({ CODE_QL: languages });
      const disabled = await configure({ CODE_QL: "" });

      // Assert
      assert.equal(JSON.parse(override["code-ql"]).languages, languages);
      assert.equal(disabled["code-ql"], "null");
    });
  });

  it("retains a project-relative build directory and rejects empty commands", async () => {
    // Arrange
    const artifact = "dist/bin";

    // Act
    const result = await configure({ BUILD: JSON.stringify({ artifact }) });
    const empty = configure({ BUILD: '{"command":""}' });

    // Assert
    assert.equal(JSON.parse(result.build).artifact, artifact);
    await assert.rejects(empty, /build[.]command must not be empty/);
  });

  it("rejects unsafe build artifact directories", async () => {
    // Arrange
    const invalid = [
      ".",
      "../escape",
      "/absolute",
      "dist/*",
      "dist\nsecret",
      "dist\\escape",
    ];

    for (const artifact of invalid) {
      // Act
      const result = configure({ BUILD: JSON.stringify({ artifact }) });

      // Assert
      await assert.rejects(result, /build[.]artifact/, artifact);
    }
  });

  it("keeps packaging opt-in and builds a snapshot when enabled without a tag", async () => {
    // Arrange
    const options = { preset: "binary", main: "./cmd/client" };

    // Act
    const defaults = await configure();
    const automatic = await configure({ PACKAGE: "true" });
    const custom = await configure({ PACKAGE: JSON.stringify(options) });

    // Assert
    assert.equal(defaults.package, "null");
    assert.deepEqual(JSON.parse(automatic.package), {
      tag: "",
      preset: "",
      main: "",
    });
    assert.deepEqual(JSON.parse(custom.package), { ...options, tag: "" });
  });

  it("accepts a prepared tag directly or with explicit package options", async () => {
    // Arrange
    const tag = "v1.2.3-rc.1";
    const options = { tag, preset: "archive", main: "./cmd/client" };

    // Act
    const automatic = await configure({ PACKAGE: tag });
    const custom = await configure({ PACKAGE: JSON.stringify(options) });

    // Assert
    assert.deepEqual(JSON.parse(automatic.package), {
      tag,
      preset: "",
      main: "",
    });
    assert.deepEqual(JSON.parse(custom.package), options);
  });

  const invalidCommands = [
    "{",
    "[]",
    '{"unknown":true}',
    '{"command":null}',
    '{"command":false}',
  ];
  for (const [key, invalid, error] of [
    ["LINT", invalidCommands, /JSON|Unknown lint|lint[.]command/],
    [
      "TEST",
      [
        ...invalidCommands,
        '{"race":"false"}',
        '{"coverage":"false"}',
        '{"coverage":"coveralls"}',
        '{"coverage":null}',
      ],
      /JSON|Unknown test|test[.](command|race|coverage)/,
    ],
    [
      "CODE_QL",
      ['{"languages":" "}', '{"config-file":false}', '{"language":"go"}'],
      /code-ql/,
    ],
    [
      "PACKAGE",
      [
        '{"tag":false}',
        '{"preset":"unknown"}',
        '{"main":false}',
        '{"artifact-paths":"*"}',
        "binary",
        "[]",
      ],
      /package/,
    ],
  ]) {
    it(`rejects invalid ${key.toLowerCase().replace("_", "-")} options`, async () => {
      for (const value of invalid) {
        // Arrange
        const env = { [key]: value };

        // Act
        const result = configure(env);

        // Assert
        await assert.rejects(result, error, value);
      }
    });
  }
});
