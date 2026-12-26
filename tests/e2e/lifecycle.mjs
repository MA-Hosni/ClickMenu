import assert from "node:assert/strict"
import { stat } from "node:fs/promises"
import path from "node:path"
import { execFile } from "node:child_process"
import { Socket } from "node:net"
import { Pool } from "pg"

export async function finishRecordings(browser, recordings, output) {
  await Promise.all(browser.contexts().map(context=>context.close()))
  const names = recordings.map(([,name]) => name)
  assert.equal(new Set(names).size,names.length,"unique recording names")
  for(const [video,name] of recordings) {
    const destination = path.join(output,name+".webm")
    await video.saveAs(destination)
    assert.ok((await stat(destination)).size > 0)
    await video.delete()
  }
  console.log("Exported recordings",names.join(", "))
}

// Only direct CLI processes. Never forward command lines, stderr or native errors.
export function command(file, args, timeout, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const child = execFile(
      file,
      args,
      { windowsHide: true, timeout, killSignal: "SIGKILL" },
      (error, stdout) => {
        signal?.removeEventListener("abort", stop)
        if (signal?.aborted) reject(new Error("Interrupted"))
        else if (error)
          reject(
            new Error(error.killed ? "Command deadline" : "Command failed")
          )
        else resolve(stdout.trim())
      }
    )
    function stop() {
      child.kill("SIGKILL")
    }
    signal?.addEventListener("abort", stop, { once: true })
  })
}

export function disposablePostgres(name, signal, run = command) {
  const label = "clickmenu.visit=" + name
  let attempted = false
  return {
    async provision(credentials) {
      attempted = true
      // Separate creation from startup so even an interrupted start is discoverable.
      await run(
        "docker",
        [
          "create",
          "--rm",
          "--name",
          name,
          "--label",
          label,
          "--publish",
          "127.0.0.1::5432",
          "--env-file",
          credentials,
          "postgres:17",
        ],
        300000,
        signal
      )
      await run("docker", ["start", name], 60000, signal)
      return run("docker", ["port", name, "5432/tcp"], 15000, signal)
    },
    async remove() {
      if (!attempted) return
      // Cleanup must also work after cancellation. Never target by name alone.
      const owned = await run(
        "docker",
        ["ps", "-aq", "--no-trunc", "--filter", "label=" + label],
        15000
      )
      if (!owned) return
      if (!/^[a-f0-9]{64}$/.test(owned))
        throw Error("Unexpected container selection")
      await run("docker", ["rm", "-f", owned], 30000)
    },
  }
}

export function visitDatabase(connectionString, signal, timeout = 30000) {
  // Only the disposable Docker mapping may reach fixture migrations and seeds.
  const target = new URL(connectionString)
  if (target.protocol !== "postgresql:" || target.hostname !== "127.0.0.1" ||
      !target.port || target.search || target.hash)
    throw new Error("Expected a disposable loopback PostgreSQL target.")
  // Own the transport so a stalled server cannot hold an active lease on abort.
  const sockets = new Set()
  const destroy = () => {
    for (const socket of sockets) socket.destroy()
  }
  signal.throwIfAborted()
  signal.addEventListener("abort", destroy, { once: true })
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 3000,
    statement_timeout: timeout,
    query_timeout: timeout + 5000,
    stream() {
      const socket = new Socket()
      if (signal.aborted) queueMicrotask(() => socket.destroy())
      sockets.add(socket)
      socket.once("close", () => sockets.delete(socket))
      return socket
    },
  })
  // Drizzle checks out a client for migrations. During that lease pg emits
  // connection errors on the client as well as rejecting the active query.
  pool.on("connect", (client) => {
    client.on("error", () => console.error("Database connection interrupted"))
  })
  pool.on("error", () => console.error("Idle database connection lost"))
  return {
    pool,
    async close(grace = 5000) {
      let timer
      try {
        await new Promise((resolve, reject) => {
          timer = setTimeout(() => {
            destroy()
            reject(Error("Pool shutdown deadline"))
          }, grace)
          pool.end().then(resolve, reject)
        })
      } finally {
        clearTimeout(timer)
        signal.removeEventListener("abort", destroy)
        destroy()
      }
    },
  }
}

export async function responseFor(page, url, action) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.url() === url && r.request().method() === "POST",
      { timeout: 45000 }
    ),
    Promise.resolve().then(action),
  ])
  if (!response.ok()) throw Error("Unexpected response")
  return response
}
