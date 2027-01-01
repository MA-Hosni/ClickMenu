import { WalletWriteContext } from "./wallet-writes"
import { useCallback, useContext, useEffect, useRef, useState } from "react"
import type { Award } from "../loyalty/wallet"
import { cartEvidence, rewardQuote } from "../loyalty/quote"
import type { CartItem, MenuItem } from "../../lib/types"
import { reconcileDineInCart } from "./dine-in-order"

type Draft = {
  evidence?: string
  id: string
  token: string
  key: string
  gross: number
  discount: number
  current: boolean
}
type Data = { identity?: { fullName: string; remaining: number }; awards: Award[]; draft?: Draft }
type Identity = { tableToken?: string; account?: string; claim?: string; generation?: string }

export function useWallet(
  { account, claim, generation, tableToken }: Identity,
  cart: CartItem[] = [],
  menu: MenuItem[] = []
) {
  const scope = generation || (account && claim ? account : undefined)
  const [result, setResult] = useState<{ scope: string; data?: Data; failed?: boolean; review?: boolean }>()
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  const shared = useContext(WalletWriteContext)
  const [local] = useState(() => new Map<string, Promise<boolean>>())
  const writes = shared ?? local
  const reviewScope = useRef<string | undefined>(undefined)
  const activeWrite = useRef(false)
  const changed = useRef(false)
  const reading = useRef(false)
  const channel = useRef<BroadcastChannel | undefined>(undefined)
  const data = scope && result?.scope === scope ? result.data : undefined
  const draft = data?.draft
  const load = useCallback(
    async function request(change?: object): Promise<boolean> {
      if (!scope) return false
      const mutation = !!change && "award" in change
      const pending = writes.get(scope)
      if (reading.current || (mutation && pending)) return false
      // Do not supersede an active write on focus. A restored view instead
      // waits for settlement before issuing its first authoritative read.
      if (pending && activeWrite.current) return false
      const id = ++seq.current
      setBusy(true)
      let finish: ((accepted: boolean) => void) | undefined
      let confirmed = false
      let uncertain = !change && reviewScope.current === scope
      if (mutation) {
        activeWrite.current = true
        writes.set(scope, new Promise(resolve => { finish = resolve }))
      } else {
        reading.current = true
        if (pending) {
          uncertain = !(await pending)
          if (seq.current !== id) return false
        }
      }
      try {
        const started = Date.now()
        const response = await fetch("/api/club/wallet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account, claim, generation, tableToken, ...change }),
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        })
        if (account && ([401,403].includes(response.status) || (!mutation && response.status===409))) {
          if (seq.current === id) setResult({scope, review:true})
          return false
        }
        if (response.status === 409 || response.status === 400) {
          if (seq.current === id)
            setResult((old) => ({ scope, review: true, data: old?.scope === scope ? old.data : undefined }))
          return false
        }
        if (!response.ok) throw new Error()
        const next: Data = await response.json()
        if (next.identity) {
          next.identity.remaining += started
          if(next.identity.remaining <= Date.now()) {
            if(seq.current===id)setResult({scope,review:true})
            return false
          }
        }
        confirmed = true
        if (change && reviewScope.current === scope) reviewScope.current = undefined
        if (mutation && active.current === request && seq.current !== id) return true
        if (seq.current === id) {
          setResult((old) => ({
            scope,
            data: next,
            review: uncertain ||
              !change &&
              old?.scope === scope &&
              (old.review || (!!old.data && next.draft?.token !== old.data.draft?.token)),
          }))
          return true
        }
      } catch {
        if (seq.current === id)
          setResult((old) => ({
            scope,
            failed: true,
            review: mutation || (old?.scope === scope && old.review),
            data: old?.scope === scope ? old.data : undefined,
          }))
      } finally {
        if (finish) {
          if (!confirmed) reviewScope.current = scope
          writes.delete(scope)
          finish(confirmed)
          // Notify other consumers even if this view disappeared mid-write.
          // Sending through our own listener avoids a redundant local echo.
          try {
            const sender = channel.current ?? new BroadcastChannel("cm-rewards")
            sender.postMessage("refresh")
            if (!channel.current) sender.close()
          } catch { /* Visibility restoration also checks the wallet. */ }
        }
        if (seq.current === id) {
          activeWrite.current = reading.current = false
          if (changed.current && !document.hidden) {
            changed.current = false
            void request()
          } else setBusy(false)
        }
      }
      return false
    },
    [account, claim, generation, scope, tableToken, writes]
  )
  const active = useRef<typeof load | undefined>(undefined)
  const invalidate = useCallback(() => {
    active.current = undefined
    changed.current = false
    seq.current++
    activeWrite.current = reading.current = false
  }, [])
  useEffect(() => {
    if (!scope) return
    active.current = load
    const refresh = () => { if (!document.hidden) { active.current=load; void load() } }
    try {
      channel.current = new BroadcastChannel("cm-rewards")
      channel.current.onmessage = () => {
        if (activeWrite.current || reading.current) changed.current = true
        else refresh()
      }
    } catch {
      /* Focus-only fallback. */
    }
    const visible = () => {
      if (!document.hidden) refresh()
      else {invalidate();setResult(undefined)}
    }
    document.addEventListener("visibilitychange", visible)
    window.addEventListener("focus", refresh)
    refresh()
    return () => {
      invalidate()
      channel.current?.close()
      channel.current = undefined
      document.removeEventListener("visibilitychange", visible)
      window.removeEventListener("focus", refresh)
    }
  }, [invalidate, load, scope])
  const deadline = data?.identity?.remaining
  useEffect(() => {
    if (!deadline || !scope) return
    const timer = window.setTimeout(() => {
      setResult({scope, review:true})
      void load()
    },Math.min(2147483647,Math.max(0,deadline-Date.now())))
    return () => clearTimeout(timer)
  },[deadline,load,scope])
  const awards = data?.awards ?? []
  const { lines, valid } = reconcileDineInCart(cart, menu)
  const items = valid
    ? lines.map((l) => ({
        id: JSON.stringify([l.entry.itemId, [...l.entry.optionIds].sort()]),
        product: l.entry.itemId,
        options: l.options.map((o): [string, number] => [o.id, o.price]),
        category: l.item!.category,
        quantity: l.entry.quantity,
        unit: l.unitPriceMillimes!,
        extras: l.unitPriceMillimes! - l.item!.price,
      }))
    : []
  const evidence = cartEvidence(items)
  const choices = awards.flatMap((award) => {
    if (
      !["available", "restored"].includes(award.state) &&
      !(award.state === "held" && draft?.id === award.id)
    )
      return []
    return (award.value === null ? items : [null]).flatMap((item) => {
      const bill = rewardQuote(items, award, item?.id)
      return bill
        ? [{ award, bill, key: item?.id ?? "", line: item ? lines[items.indexOf(item)] : null }]
        : []
    })
  })
  const selected = choices.find(
    (c) =>
      draft?.id === c.award.id &&
      draft.key === c.key &&
      draft.current &&
      draft.evidence === evidence &&
      draft.discount === c.bill.discount &&
      draft.gross === c.bill.gross
  )
  const failed = result?.scope === scope && (result?.failed || result?.review)
  const accepted = useCallback(
    (token?: string) => {
      if (!token || !scope || active.current !== load) return
      setResult((old) =>
        old?.scope === scope && old.data?.draft?.token === token
          ? { scope, data: { awards: old.data.awards, identity: old.data.identity } }
          : old
      )
      try { channel.current?.postMessage("refresh") } catch { /* A closed view will revalidate. */ }
    },
    [load, scope]
  )
  return {
    member: !!account,
    fullName: data?.identity?.fullName,
    accepted,
    awards,
    choices,
    selected,
    draft,
    busy,
    failed,
    loaded: !!data,
    blocked:
      !!scope && (busy || (!!account && !data?.identity) || (!!draft && (!selected || failed)) || (!!result?.review && result.scope === scope)),
    refresh: () => load({}),
    choose: (choice?: (typeof choices)[number]) =>
      load({
        evidence: choice && evidence,
        previous: draft?.token ?? null,
        award: choice?.award.id ?? null,
        items:
          choice && cart.map((i) => ({ productId: i.itemId, quantity: i.quantity, optionIds: i.optionIds })),
        key: choice?.key ?? "",
        gross: choice?.bill.gross ?? 0,
        discount: choice?.bill.discount ?? 0,
      }),
  }
}
