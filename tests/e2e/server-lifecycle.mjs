import { command } from "./lifecycle.mjs"

const windows = process.platform === "win32"
const stopped = (child) =>
  !child?.pid || child.exitCode !== null || child.signalCode !== null
const terminate = (child) =>
  windows
    ? command("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], 15000)
    : process.kill(-child.pid, "SIGTERM")
const force = (child) =>
  windows ? child.kill("SIGKILL") : process.kill(-child.pid, "SIGKILL")

export class LifecycleError extends Error {}

export async function stopChild(
  child,
  signal,
  stop = terminate,
  timeout = 20000,
  escalate = force
) {
  if (stopped(child)) {
    if (signal)
      throw new LifecycleError(
        "Server stopped before shutdown: " +
          (child?.signalCode ?? child?.exitCode ?? "missing")
      )
    return
  }
  signal?.throwIfAborted()
  let timer, onExit, onError, onAbort
  const exited = new Promise((resolve, reject) => {
    onExit = resolve
    onError = () => reject(new LifecycleError("Server process error"))
    child.once("exit", onExit)
    child.once("error", onError)
  })
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new LifecycleError("Server shutdown deadline")),
      timeout
    )
    onAbort = () => reject(signal.reason)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
  try {
    await Promise.race([deadline, Promise.all([exited, stop(child)])])
    // taskkill /F normally exits with code 1. POSIX receives group SIGTERM.
    if (
      signal &&
      !(
        child.exitCode === 0 ||
        (windows ? child.exitCode === 1 : child.signalCode === "SIGTERM")
      )
    )
      throw new LifecycleError(
        "Server stopped unexpectedly: " + (child.signalCode ?? child.exitCode)
      )
  } catch (error) {
    if (!stopped(child)) {
      clearTimeout(timer)
      escalate(child)
      await Promise.race([
        exited,
        new Promise((resolve) => {
          timer = setTimeout(resolve, 3000)
        }),
      ])
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener("abort", onAbort)
    child.off("exit", onExit)
    child.off("error", onError)
  }
}

export function replacement(current, signal, launch, stop) {
  let busy = false
  return async () => {
    if (busy) throw new LifecycleError("Server restart in progress")
    busy = true
    try {
      await stopChild(current(), signal, stop)
      signal.throwIfAborted()
      await launch()
    } finally {
      busy = false
    }
  }
}
