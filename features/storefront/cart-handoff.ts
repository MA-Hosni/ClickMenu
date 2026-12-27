// Chrome can grant a queued Web Lock before propagating the previous
// localStorage write to that renderer. Publish a short-lived fingerprint
// through the same lock manager, never the selections or table token.
// Called only inside the exclusive table lock.
const lease = 3000

async function fingerprint(raw: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(raw)
  )
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

async function latest(key: string) {
  const prefix = "cm-cart-write:" + key + ":"
  let sequence = 0
  let expected = ""
  for (const { name } of (await navigator.locks.query()).held ?? []) {
    if (!name?.startsWith(prefix)) continue
    const [generation, expires, hash] = name.slice(prefix.length).split(":")
    if (
      Number(expires) > Date.now() &&
      Number.isSafeInteger(Number(generation)) &&
      Number(generation) > sequence
    ) {
      sequence = Number(generation)
      expected = hash
    }
  }
  return { prefix, sequence, expected }
}

export async function publishCartWrite(key: string, raw: string) {
  if (typeof window === "undefined" || !navigator.locks?.query) return
  const { prefix, sequence } = await latest(key)
  const marker =
    prefix +
    (sequence + 1) +
    ":" +
    (Date.now() + lease) +
    ":" +
    (await fingerprint(raw))
  await new Promise<void>((resolve, reject) => {
    void navigator.locks
      .request(marker, { mode: "exclusive", ifAvailable: true }, () => {
        resolve()
        return new Promise<void>((release) => window.setTimeout(release, lease))
      })
      .catch(reject)
  })
}

export async function awaitCartWrite(key: string) {
  if (typeof window === "undefined" || !navigator.locks?.query) return
  const { expected } = await latest(key)
  if (!expected) return
  const matches = async () =>
    (await fingerprint(localStorage.getItem(key) ?? "")) === expected
  if (await matches()) return
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: unknown) => {
      clearTimeout(timer)
      window.removeEventListener("storage", check)
      if (error) reject(error)
      else resolve()
    }
    const check = () => {
      void matches().then((current) => {
        if (current) finish()
      }, finish)
    }
    const timer = window.setTimeout(
      () => finish(new Error("Cart write not visible")),
      lease
    )
    window.addEventListener("storage", check)
    check()
  })
}
