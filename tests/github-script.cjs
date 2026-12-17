const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

async function runScript(step, { context, env, github }) {
  const outputs = {};
  const core = {
    info() {},
    setOutput(key, value) {
      outputs[key] = value;
    },
  };
  const execute = new AsyncFunction(
    "require",
    "core",
    "context",
    "github",
    "process",
    step.with.script,
  );
  await execute(require, core, context, github, { env });
  return outputs;
}

module.exports = { runScript };
