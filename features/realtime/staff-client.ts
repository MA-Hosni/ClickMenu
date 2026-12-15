import { report } from "../../lib/monitoring/report"
import type { createClient } from "@ably/pubsub-device"
import type { reconcile } from "./reconcile"

export function connectStaff(
  view: ReturnType<typeof reconcile>,
  loadClient = async () => (await import("@ably/pubsub-device")).createClient
) {
  let client: ReturnType<typeof createClient> | undefined
  let stopped = false
  let retry: ReturnType<typeof setTimeout>
  let failures = 0
  async function grant() {
    const response = await fetch("/api/realtime/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audience: "staff" }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw Number(response.headers.get("Retry-After")) || 0
    return (await response.json()) as { token: string; channel: string }
  }
  function reconnect(error: unknown) {
    if (stopped) return
    clearTimeout(retry)
    const old = client
    client = undefined
    old?.close()
    view.connection(false)
    const seconds = Math.max(
      typeof error === "number" ? error : 0,
      Math.min(300, 15 * 2 ** Math.min(failures++, 5))
    )
    retry = setTimeout(start, seconds * 1000 + Math.random() * 1000)
  }
  async function start() {
    try {
      const initial = await grant()
      if (stopped) return
      const create = await loadClient()
      if (stopped) return
      let first = true
      const current = (client = create({
        endpoint: "main.realtime.ably.net",
        transports: ["web_socket"],
        fallbackHosts: [],
        logLevel: 0,
        authCallback(_, done) {
          if (first) {
            first = false
            done(null, initial.token)
            return
          }
          if (stopped) return done("Closed", null)
          grant()
            .then((next) => {
              if (stopped || client !== current || next.channel !== initial.channel) throw new Error()
              done(null, next.token)
            })
            .catch((error) => {
              done("Authorization unavailable", null)
              if (client === current) reconnect(error)
            })
        },
      }))
      const channel = current.channels.get(initial.channel)
      let subscribed = false
      function sync() {
        if (client !== current || stopped) return
        if (current.connection.state === "failed" || channel.state === "failed") return reconnect(0)
        const live = subscribed && current.connection.state === "connected" && channel.state === "attached"
        if (live) failures = 0
        view.connection(live)
      }
      current.connection.on(sync)
      channel.on(sync)
      for (const name of ["sessions.changed", "operations.changed"]) {
        await channel.subscribe(name, (message) => {
          if (!stopped && client === current) view.invalidate(message.data)
        })
        if (stopped || client !== current) return
      }
      subscribed = true
      sync()
    } catch (error) {
      if (!stopped && error instanceof Error) report(error, "realtime")
      reconnect(error)
    }
  }
  void start()
  return () => {
    stopped = true
    clearTimeout(retry)
    client?.close()
  }
}
