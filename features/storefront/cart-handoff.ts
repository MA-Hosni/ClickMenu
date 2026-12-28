// Chrome can grant a queued Web Lock before propagating the previous
// localStorage write to that renderer. Publish a short-lived fingerprint
// through the same lock manager, never the selections or table token.
// Called only inside the exclusive table lock.
const lease = 3000
const writers = new Map<string, { marker: string; release: () => void }>()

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
      Number.isSafeInteger(Number(generation)) &&
      Number(generation) > sequence
    ) {
      sequence = Number(generation)
      // Own writes are synchronous. A closed sibling must never resurrect
      // this renderer's superseded marker, even when its clock was paused.
      expected =
        Number(expires) > Date.now() && writers.get(key)?.marker !== name
          ? hash
          : ""
    }
  }
  return { prefix, sequence, expected }
}

// Acquire the visibility marker BEFORE committing. Only the synchronous
// storage write determines success once the lease is installed. Never let a
// delayed grant write after the exclusive table operation has returned.
export async function commitCartWrite(
  key: string,
  raw: string,
  commit: () => void
) {
  if (typeof window === "undefined") return commit()
  const { prefix, sequence } = await latest(key)
  const hash = await fingerprint(raw)
  const expires = Date.now() + lease
  const marker = prefix + (sequence + 1) + ":" + expires + ":" + hash
  await new Promise<void>((resolve, reject) => {
    let pending = true
    const fail = (error: unknown) => {
      if (!pending) return
      pending = false
      clearTimeout(deadline)
      reject(error)
    }
    const deadline = window.setTimeout(
      () => fail(Error("Cart marker timed out")),
      lease
    )
    try {
      void navigator.locks
        .request(marker, { mode: "exclusive", ifAvailable: true }, (lock) => {
          if (!pending) return
          if (!lock || Date.now() >= expires)
            return fail(Error("Cart marker unavailable"))
          let release!: () => void
          const held = new Promise<void>((done) => {
            release = done
          })
          const retire = () => {
            window.removeEventListener("storage", changed)
            clearTimeout(timer)
            if (writers.get(key)?.marker === marker) writers.delete(key)
            release()
          }
          const changed = (event: StorageEvent) => {
            if (event.key === key && localStorage.getItem(key) !== raw) retire()
          }
          const timer = window.setTimeout(retire, lease)
          window.addEventListener("storage", changed)
          const previous = writers.get(key)
          try {
            commit()
          } catch (error) {
            retire()
            fail(error)
            return
          }
          pending = false
          clearTimeout(deadline)
          resolve()
          previous?.release()
          writers.set(key, { marker, release: retire })
          return held
        })
        .catch(fail)
    } catch (error) {
      fail(error)
    }
  })
}

export async function awaitCartWrite(key: string) {
  if (typeof window === "undefined") return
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
