import assert from "node:assert/strict"
import { distribution } from "./operations.mjs"

export async function bounded(work, timeout = 15000) {
  let timer
  try {
    return await Promise.race([
      work,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(Error("Ingress drain deadline")),
          timeout
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export function meter(timeout = 15000) {
  const bucket = () => ({ samples: new Map(), started: 0, active: 0, peak: 0 })
  const setup = bucket(),
    measured = bucket(),
    drain = bucket()
  const counts = new Map(),
    minutes = []
  let phase = setup,
    start,
    end,
    idle,
    overlap = 0,
    races = 0
  function record(endpoint) {
    // Ownership is fixed at admission, including completions after end().
    const owner = phase,
      at = performance.now()
    owner.started++
    owner.peak = Math.max(owner.peak, ++owner.active)
    if (owner === measured) {
      const n = (counts.get(endpoint) ?? 0) + 1
      counts.set(endpoint, n)
      if (endpoint === "POST /api/dine-in/orders")
        overlap = Math.max(overlap, n)
      if (endpoint === "POST /api/admin/settlement" && n === 2) races++
    }
    let done = false
    return (status) => {
      assert.ok(!done, "Duplicate completion")
      done = true
      const key = endpoint + " " + status
      if (!owner.samples.has(key)) owner.samples.set(key, [])
      owner.samples.get(key).push(Math.ceil(performance.now() - at))
      if (owner === measured) {
        counts.set(endpoint, counts.get(endpoint) - 1)
        const minute = Math.floor((at - start) / 60000)
        minutes[minute] = (minutes[minute] ?? 0) + 1
      }
      owner.active--
      if (!setup.active && !measured.active && !drain.active) idle?.()
    }
  }
  function summary({ samples, started, active, peak }) {
    const endpoints = Object.fromEntries(
      [...samples].map(([op, t]) => [op, distribution(t)])
    )
    const completed = Object.values(endpoints).reduce((n, v) => n + v.count, 0)
    assert.equal(completed + active, started)
    return { started, completed, active, peak, endpoints }
  }
  function validate(owner) {
    const result = summary(owner)
    assert.equal(result.active, 0)
    for (const key of owner.samples.keys())
      assert.ok(key.endsWith(" 200"), "Unexpected response " + key)
    return result
  }
  async function waitIdle() {
    if (setup.active || measured.active || drain.active) {
      try {
        await bounded(
          new Promise((resolve) => {
            idle = resolve
          }),
          timeout
        )
      } finally {
        idle = undefined
      }
    }
  }
  function snapshot() {
    return {
      seconds: ((end ?? performance.now()) - start) / 1000,
      overlap,
      races,
      minutes,
      ...summary(measured),
    }
  }
  return {
    record,
    snapshot,
    waitIdle,
    async begin() {
      assert.equal(phase, setup)
      await waitIdle()
      const result = validate(setup)
      assert.ok(result.started, "No setup observations")
      start = performance.now()
      phase = measured
      return result
    },
    end() {
      assert.equal(phase, measured)
      end = performance.now()
      phase = drain
    },
    async finish() {
      assert.equal(phase, drain)
      await waitIdle()
      const result = snapshot()
      assert.equal(result.active, 0)
      assert.equal(
        minutes.reduce((a, b) => a + b, 0),
        result.completed
      )
      return { ...result, setup: validate(setup), drain: validate(drain) }
    },
    report() {
      for (const [label, owner] of Object.entries({ setup, measured, drain }))
        console.log(label, JSON.stringify(summary(owner)))
    },
  }
}

export function validateRecovery(endpoints, cancellations) {
  const orders = "POST /api/dine-in/orders"
  const overview = "GET /api/admin/tables/overview"
  const expected = {
    [orders + " 201"]: 11,
    [orders + " 200"]: 1,
    [orders + " [changed] 409"]: 1,
    "POST /api/dine-in/context [outage] 503": 1,
  }
  for (const [key, value] of Object.entries(endpoints)) {
    if (Object.hasOwn(expected, key)) continue
    if (
      key === overview + " aborted" &&
      value.count <= cancellations &&
      endpoints[overview + " 200"]?.count
    )
      continue
    assert.ok(key.endsWith(" 200"), "Unexpected response " + key)
  }
  for (const [key, count] of Object.entries(expected))
    assert.equal(endpoints[key]?.count, count, key)
}
