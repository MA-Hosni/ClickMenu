import path from "node:path";

export function createPlaywrightInvocation(workspace, repositoryRoot) {
  const workingDirectory = path.resolve(workspace);
  return {
    cwd: workingDirectory,
    args: ["test", `--config=${path.join(repositoryRoot, "tests", "browser", "playwright.config.mjs")}`],
  };
}
