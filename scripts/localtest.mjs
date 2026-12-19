import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)

export function localEndpoint(endpoint) {
  return /^(?:npipe:\/\/\/+\.\/pipe\/[\w.-]+|unix:\/\/\/[^/].*)$/.test(endpoint)
}

export function isolate(env) {
  const keep = /^(?:path|pathext|systemroot|windir|comspec|temp|tmp|tmpdir|home|userprofile|localappdata|appdata|programdata|programfiles(?:\(x86\))?|programw6432|systemdrive|number_of_processors|processor_architecture|lang|term|username|docker_context|docker_host|docker_config|openssl_conf)$/i
  for (const key of Object.keys(env)) if (!keep.test(key)) delete env[key]
}

function check(file, args, message) {
  try {
    return execFileSync(file, args, {
      stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", windowsHide: true, timeout: 15000,
    }).trim()
  } catch {
    throw Error(message)
  }
}

export function preflight() {
  if (process.versions.node.split(".")[0] !== "26") throw Error("Use Node.js 26 and run npm ci.")
  try {
    for (const pkg of ["next", "@playwright/test", "pg", "drizzle-orm", "typescript"]) require.resolve(pkg)
  } catch {
    throw Error("Missing dependencies. Run npm ci in the repository root.")
  }
  const docker = "Start local Docker Desktop with Linux containers and check docker context show."
  if (process.env.DOCKER_HOST) throw Error("Unset DOCKER_HOST in this terminal and select a local Docker context.")
  process.env.DOCKER_CONTEXT = check("docker", ["context", "show"], docker)
  const endpoint = check("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], docker)
  if (!localEndpoint(endpoint)) throw Error("Select a local Docker socket or named pipe. Remote Docker is unsupported.")
  if (check("docker", ["info", "--format", "{{.OSType}}"], docker) !== "linux") throw Error(docker)
  check("docker", ["image", "inspect", "--format", "{{.Id}}", "postgres:17"], "Run docker pull postgres:17 once.")
  const chrome = process.platform === "win32"
    ? [process.env.LOCALAPPDATA, process.env.ProgramFiles, process.env["ProgramFiles(x86)"]]
        .filter(Boolean).map(dir => path.join(dir, "Google/Chrome/Application/chrome.exe"))
    : ["/opt/google/chrome/chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
  if (!chrome.some(file => existsSync(file))) throw Error("Install Google Chrome stable in its standard location.")
  const ssl = "Use OpenSSL 3 on PATH or Git for Windows with bundled OpenSSL."
  if (process.platform === "win32") {
    const fallback = path.join(process.env.ProgramFiles || "C:/Program Files", "Git/usr/bin")
    if (existsSync(path.join(fallback, "openssl.exe"))) process.env.PATH += path.delimiter + fallback
  }
  if (!/^OpenSSL 3\./.test(check("openssl", ["version"], ssl))) throw Error(ssl)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  isolate(process.env)
  try {
    preflight()
    const android = process.argv[2] === "--android"
    if (android && process.argv[3] !== "--prepare") {
      console.log("Desktop prerequisites ready. No services or forwarding started.")
      try {
        check("adb", ["version"], "Android SDK Platform-Tools (adb) needed for the manual USB step.")
        console.log("adb found. Device authorization and trust have not been checked.")
      } catch (error) {
        console.log(error.message)
      }
      console.log("Read docs/v2/pre-m07-d/README.md before npm run localtest:android -- --prepare. USB routing and device trust are manual.")
    } else {
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error("Run npm run localtest in a private interactive terminal.")
      await import("../tests/support/next-server-only.mjs")
      process.argv.splice(2, Infinity, android ? "--usb" : "--production")
      await import("../tests/e2e/owner.mjs")
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
