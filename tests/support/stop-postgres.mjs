import { setTimeout as wait } from "node:timers/promises"

// These fixtures use docker run --rm. A successful stop may return while the
// daemon still lists the container. Only an exact-name absence proves cleanup.
export async function stopPostgres(docker, name) {
  const stopped = docker(["stop", name])
  const inspect = () => {
    const result = docker(["ps", "-a", "--filter", `name=^/${name}$`, "--format", "{{.Names}}"])
    if (result.status !== 0) throw Error("Could not verify disposable PostgreSQL cleanup")
    return result.stdout.trim() === ""
  }
  if (inspect()) return
  if (stopped.status === 0) {
    for (const delay of [50, 100, 200, 400]) {
      await wait(delay)
      if (inspect()) return
    }
  }
  // The daemon can also finish auto-removal between inspection and this fallback.
  docker(["rm", "-f", name])
  for (const delay of [50, 100, 200, 400, 800]) {
    await wait(delay)
    if (inspect()) return
  }
  throw Error("Disposable PostgreSQL container remained after cleanup")
}
