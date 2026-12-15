import { useCallback, useEffect, useRef, useState } from "react"

export type Read = (path: string, signal: AbortSignal) => Promise<Response>

// Shared within one mounted workspace. A changed filter must respect the same endpoint's cooldown.
export function useStaffRead(expire: () => void): Read {
  const blocked = useRef(new Map<string, number>())
  return useCallback(
    async (path, signal) => {
      const endpoint = path.split("?")[0]
      const wait = (blocked.current.get(endpoint) ?? 0) - Date.now()
      if (wait > 0)
        return new Response(null, { status: 429, headers: { "Retry-After": String(Math.ceil(wait / 1000)) } })
      const response = await fetch(path, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      })
      signal.throwIfAborted()
      if (response.status === 401 || response.status === 403) expire()
      if (response.status === 429 || Number(response.headers.get("Retry-After")) > 0) {
        const delay = Number(response.headers.get("Retry-After")) || 5
        blocked.current.set(endpoint, Date.now() + delay * 1000)
      }
      return response
    },
    [expire],
  )
}

type State<T> = { data?: T; loading: boolean; error?: number; waiting?: boolean }

// Each query/visit owns a keyed component. Page requests retain the last successful data.
export function usePage<T>(
  read: Read,
  first: string,
  decode: (value: T, previous: T | undefined, path: string) => T,
) {
  const [state, setState] = useState<State<T>>({ loading: true })
  const active = useRef<AbortController | null>(null)
  const last = useRef(first)
  const timer = useRef<number | undefined>(undefined)
  const load = useCallback(
    async (path: string) => {
      if (active.current) return
      const controller = new AbortController()
      active.current = controller
      last.current = path
      setState((old) => ({ data: old.data, loading: true }))
      try {
        const response = await read(path, controller.signal)
        if (controller.signal.aborted) return
        if (!response.ok) {
          const wait = Number(response.headers.get("Retry-After")) || (response.status === 429 ? 5 : 0)
          if (wait > 0)
            timer.current = window.setTimeout(() => setState((s) => ({ ...s, waiting: false })), wait * 1000)
          setState((old) => ({ data: old.data, loading: false, error: response.status, waiting: wait > 0 }))
          return
        }
        const data = await response.json()
        if (controller.signal.aborted) return
        setState((old) => {
          try {
            return { data: decode(data, old.data, path), loading: false }
          } catch {
            return { data: old.data, loading: false, error: 500 }
          }
        })
      } catch {
        if (!controller.signal.aborted) setState((old) => ({ data: old.data, loading: false, error: 500 }))
      } finally {
        if (active.current === controller) active.current = null
      }
    },
    [read, decode],
  )
  useEffect(() => {
    const id = window.setTimeout(() => void load(first), 0)
    return () => {
      clearTimeout(id)
      clearTimeout(timer.current)
      active.current?.abort()
      active.current = null
    }
  }, [first, load])
  return { ...state, load, retry: () => void load(last.current) }
}
