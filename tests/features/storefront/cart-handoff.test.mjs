import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
import "../../support/register-types.mjs"

const dine = createRequire(import.meta.url)(
  "../../../features/storefront/dine-in-order.ts"
)
const token = "A".repeat(43)
const payload = {
  tableToken: token,
  items: [{ productId: "toast", quantity: 1, optionIds: [] }],
  claim: "a".repeat(64),
}
const operation = dine.createPendingDineInSubmission(
  dine.createDineInIdempotencyKey(),
  payload
)
const lines = dine.cartFromDineInPayload(payload)
const fail = () => {
  throw Error("marker unavailable")
}

function fixture(t, locks) {
  const data = new Map()
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  for (const [object, key, value] of [
    [
      globalThis,
      "window",
      Object.assign(new EventTarget(), { setTimeout, clearTimeout }),
    ],
    [navigator, "locks", locks],
  ]) {
    const original = Object.getOwnPropertyDescriptor(object, key)
    Object.defineProperty(object, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(object, key, original)
      else delete object[key]
    })
  }
  return storage
}

for (const fault of ["query", "request", "not granted", "fingerprint"]) {
  test("no partial reservation on marker failure: " + fault, async (t) => {
    const storage = fixture(t, {
      query: async () => (fault === "query" ? fail() : { held: [] }),
      request: async (_, options, callback) =>
        fault === "not granted" ? callback(null) : fail(),
    })
    if (fault === "fingerprint") {
      const digest = crypto.subtle.digest.bind(crypto.subtle)
      t.mock.method(crypto.subtle, "digest", (alg, data) =>
        new TextDecoder().decode(data).startsWith("{")
          ? fail()
          : digest(alg, data)
      )
    }
    const key = await dine.tableCartStorageKey(token)
    storage.setItem(key, JSON.stringify(lines))
    assert.equal(
      await dine.saveDineInCart(storage, token, lines, operation),
      false
    )
    assert.equal(storage.getItem(key), JSON.stringify(lines))
  })
}
test("unavailable cart coordination permits pending recovery and blocks an unverified debit", async (t) => {
  const locks = {
    request: (_name, _options, callback) => callback({}),
    query: async () => fail(),
  }
  const storage = fixture(t, locks)
  const key = await dine.tableCartStorageKey(token)
  const raw = JSON.stringify({
    reserved: await dine.deriveTableStorageId(operation.idempotencyKey),
    items: lines,
  })
  storage.setItem(key, raw)
  await dine.savePendingDineInSubmission(storage, token, operation)
  const stored = await dine.withDineInTableLock(
    token,
    () =>
      dine.loadPendingDineInSubmission(storage, token, {
        get: async () => null,
      }),
    locks
  )
  assert.deepEqual(stored.operation, operation)
  await assert.rejects(dine.consumeSubmittedCart(storage, token, operation))
  assert.equal(storage.getItem(key), raw)
})

test("expired grant cannot commit, even when the lock eventually arrives", async (t) => {
  const storage = fixture(t, {
    query: async () => ({ held: [] }),
    request: async (_, options, grant) => {
      const expired = Date.now() + 4000
      t.mock.method(Date, "now", () => expired)
      return grant({})
    },
  })
  assert.equal(await dine.saveDineInCart(storage, token, lines), false)
  assert.equal(storage.getItem(await dine.tableCartStorageKey(token)), null)
})

test("failed storage and stale snapshots cannot overwrite a sibling", async (t) => {
  const storage = fixture(t, {
    query: async () => ({ held: [] }),
    request: async (_, options, grant) => grant({}),
  })
  const key = await dine.tableCartStorageKey(token)
  storage.setItem(key, "[]")
  assert.equal(
    await dine.saveDineInCart(storage, token, lines, undefined, null),
    false
  )
  assert.equal(
    await dine.saveDineInCart({ ...storage, setItem: fail }, token, lines),
    false
  )
  assert.equal(storage.getItem(key), "[]")
})

test("post-write lock rejection cannot undo reservation or double debit additional items", async (t) => {
  const locks = {
    query: async () => ({ held: [] }),
    request: async (_, options, grant) => {
      void grant({})
      fail()
    },
  }
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const storage = fixture(t, locks)
  const key = await dine.tableCartStorageKey(token)
  const extra = [{ ...lines[0], quantity: 3 }]
  assert.equal(
    await dine.saveDineInCart(storage, token, extra, operation),
    true
  )
  const id = await dine.deriveTableStorageId(operation.idempotencyKey)
  assert.equal(JSON.parse(storage.getItem(key)).reserved, id)
  await dine.consumeSubmittedCart(storage, token, operation)
  const raw = storage.getItem(key)
  assert.equal(JSON.parse(raw).consumed, id)
  assert.equal(JSON.parse(raw).items[0].quantity, 2)
  locks.query = fail
  await dine.consumeSubmittedCart(storage, token, operation)
  assert.equal(storage.getItem(key), raw)
  t.mock.timers.tick(4000)
})

test("receipt debit waits for the sibling reservation and keeps its extra quantity", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const key = await dine.tableCartStorageKey(token)
  const raw = JSON.stringify({
    reserved: await dine.deriveTableStorageId(operation.idempotencyKey),
    items: [{ ...lines[0], quantity: 2 }],
  })
  const hash = btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw))
      )
    )
  )
  const name = "cm-cart-write:" + key + ":4:" + (Date.now() + 3000) + ":" + hash
  const storage = fixture(t, {
    query: async () => ({ held: [{ name }] }),
    request: async (_, options, grant) => grant({}),
  })
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original)
    else delete globalThis.localStorage
  })
  const waiting = Promise.withResolvers()
  const listen = window.addEventListener.bind(window)
  window.addEventListener = (...args) => {
    listen(...args)
    waiting.resolve()
  }
  const debit = dine.consumeSubmittedCart(storage, token, operation)
  await waiting.promise
  assert.equal(storage.getItem(key), null)
  storage.setItem(key, raw)
  window.dispatchEvent(new Event("storage"))
  await debit
  assert.equal(JSON.parse(storage.getItem(key)).items[0].quantity, 1)
  t.mock.timers.tick(4000)
})
