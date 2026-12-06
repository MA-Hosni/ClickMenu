import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const resultsDirectory = path.join(tmpdir(), `clickmenu-e2e-smoke-${randomUUID()}`);
const safeEnvironment = {};
for (const key of ["PATH", "Path", "SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "ProgramFiles", "PATHEXT", "ComSpec"]) {
  if (process.env[key]) safeEnvironment[key] = process.env[key];
}
safeEnvironment.NODE_ENV = "test";
safeEnvironment.CLICKMENU_E2E_RESULTS_DIR = resultsDirectory;

const server = createServer((request, response) => {
  if (request.method === "GET" && request.url === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  if (request.method !== "GET" || request.url !== "/") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>ClickMenu browser smoke</title></head><body><main><h1>ClickMenu browser test</h1><p>This local response does not access application data.</p></main></body></html>");
});

function listen() {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
}

function runPlaywright() {
  return new Promise((resolve, reject) => {
    const config = path.join(root, "tests", "e2e", "playwright.config.ts");
    const child = spawn(process.execPath, [
      path.join(root, "node_modules", "@playwright", "test", "cli.js"),
      "test",
      `--config=${config}`,
    ], {
      cwd: root,
      env: {
        ...safeEnvironment,
        CLICKMENU_E2E_BASE_URL: `http://127.0.0.1:${server.address().port}`,
      },
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
}

await mkdir(resultsDirectory);
let exitCode = 1;
try {
  await listen();
  exitCode = await runPlaywright();
} catch (error) {
  process.stderr.write(`Browser smoke runner failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
} finally {
  await new Promise((resolve) => server.close(resolve));
}
process.stdout.write(`Playwright report directory: ${resultsDirectory}\n`);
process.exitCode = exitCode;
