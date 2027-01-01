// Invalidate only. Never put an identity, session or report in a message.
const event = "clickmenu:admin-session-change"

export function sessionChanged(broadcast = false) {
  window.dispatchEvent(new Event(event))
  if (!broadcast) return
  try {
    const channel = new BroadcastChannel(event)
    channel.postMessage(null)
    channel.close()
  } catch {
    try {
      localStorage.setItem(event, "changed")
      localStorage.removeItem(event)
    } catch {}
  }
}

export function onSessionChange(clear: () => void) {
  let channel: BroadcastChannel | undefined
  try {
    channel = new BroadcastChannel(event)
    channel.onmessage = clear
  } catch {}
  const storage = (e: StorageEvent) => {
    if (e.key === event && e.newValue) clear()
  }
  window.addEventListener(event, clear)
  window.addEventListener("storage", storage)
  return () => {
    window.removeEventListener(event, clear)
    window.removeEventListener("storage", storage)
    channel?.close()
  }
}
