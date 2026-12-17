const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { runScript } = require("../github-script.cjs");
const { loadWorkflow } = require("./load-workflow.cjs");

const { steps } = loadWorkflow("prepare-package-release").jobs.prepare;

function prepare(id, options) {
  return runScript(
    steps.find((step) => step.id === id),
    options,
  );
}

describe("prepare-package-release.yml", () => {
  for (const [eventName, ref, allowed] of [
    ["workflow_dispatch", "refs/heads/main", true],
    ["schedule", "refs/heads/main", true],
    ["workflow_dispatch", "refs/tags/v1.2.3", true],
    ["pull_request", "refs/heads/main", false],
    ["workflow_dispatch", "refs/heads/feature", false],
    ["schedule", "refs/tags/v1.2.3", false],
  ]) {
    it(`${allowed ? "allows" : "rejects"} ${eventName} on ${ref}`, async () => {
      // Arrange
      const payload = { repository: { default_branch: "main" } };

      // Act
      const event = prepare("event", { context: { eventName, ref, payload } });

      // Assert
      if (allowed) await assert.doesNotReject(event);
      else await assert.rejects(event, /Release preparation requires/);
    });
  }

  it("preserves the planned tag and changes, or recovers the retried tag", async () => {
    // Arrange
    const plan = (ref, tag, changes) =>
      prepare("identity", {
        context: { ref },
        env: { TAG: tag, HAS_CHANGES: changes },
      });

    // Act
    const unchanged = await plan("refs/heads/main", "v1.2.3", "false");
    const planned = await plan("refs/heads/main", "v1.2.3-rc.1", "true");
    const retry = await plan("refs/tags/v1.2.3", "", "");
    const invalid = plan("refs/tags/invalid", "", "");

    // Assert
    assert.deepEqual(unchanged, { "has-changes": false, tag: "v1.2.3" });
    assert.deepEqual(planned, { "has-changes": true, tag: "v1.2.3-rc.1" });
    assert.deepEqual(retry, { "has-changes": true, tag: "v1.2.3" });
    await assert.rejects(invalid, /semantic versions/);
  });

  for (const [status, releases] of [
    ["no-changes", undefined],
    ["ready", [{ tag: "v1.2.3", published: false }]],
    ["released", [{ tag: "v1.2.3", published: true }]],
  ]) {
    it(`returns the expected tag for ${status}`, async () => {
      // Arrange
      const env = {
        TAG: "v1.2.3",
        HAS_CHANGES: String(releases !== undefined),
        RELEASES: JSON.stringify(releases),
      };

      // Act
      const result = await prepare("result", { env });

      // Assert
      assert.deepEqual(result, {
        status,
        tag: status === "ready" ? env.TAG : "",
      });
    });
  }

  it("rejects missing, mismatched and unverified release states", async () => {
    // Arrange
    const invalid = [
      [],
      [{ tag: "v1.2.4", published: false }],
      [{ tag: "v1.2.3" }],
    ];

    for (const releases of invalid) {
      // Act
      const result = prepare("result", {
        env: {
          HAS_CHANGES: "true",
          TAG: "v1.2.3",
          RELEASES: JSON.stringify(releases),
        },
      });

      // Assert
      await assert.rejects(
        result,
        /verified publication state/,
        JSON.stringify(releases),
      );
    }
  });
});
