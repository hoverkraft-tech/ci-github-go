const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function isReleaseFile({ type, extra }) {
  return (
    type === "Archive" ||
    type === "Checksum" ||
    (type === "Binary" && extra?.Format === "binary")
  );
}

function copyFile(project, stage, file) {
  if (!file.name || /^[.]|[/\\\r\n]/.test(file.name))
    throw new Error("Invalid release filename.");
  const source = fs.realpathSync(path.resolve(project, file.path));
  if (!source.startsWith(project + path.sep) || !fs.statSync(source).isFile()) {
    throw new Error("Expected a regular file inside the project.");
  }
  fs.copyFileSync(
    source,
    path.join(stage, file.name),
    fs.constants.COPYFILE_EXCL,
  );
}

const ReleaseArtifacts = {
  stage({
    artifacts,
    workspace,
    directory,
    tempDirectory,
    tag,
    runId,
    attempt,
  }) {
    const files = artifacts.filter(isReleaseFile);
    if (!files.some((file) => file.type !== "Checksum")) {
      throw new Error("GoReleaser produced no archives or binaries.");
    }

    const root = fs.realpathSync(workspace);
    const project = fs.realpathSync(path.resolve(root, directory));
    if (project !== root && !project.startsWith(root + path.sep)) {
      throw new Error("Project outside workspace.");
    }

    const stage = fs.mkdtempSync(path.join(tempDirectory, "go-release-"));
    for (const file of files) copyFile(project, stage, file);
    return {
      path: stage,
      name: `go-release-${tag || "snapshot"}-${runId}-${attempt}-${randomUUID()}`,
    };
  },
};

module.exports = { ReleaseArtifacts };
