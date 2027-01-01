import { useCallback, useEffect, useRef, useState } from "react"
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
  const writing = useRef(false)
  const queued = useRef(false)
  const data = result?.scope === scope ? result?.data : undefined
  const draft = data?.draft
  const load = useCallback(
    async function request(change?: object): Promise<boolean> {
      if (!scope) return false
      if (writing.current) {
        queued.current = true
        return false
      }
      const mutation = !!change && "award" in change
      writing.current = mutation
      const id = ++seq.current
      setBusy(true)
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
        if (seq.current === id) {
          setResult((old) => ({
            scope,
            data: next,
            review:
              !change &&
              old?.scope === scope &&
              (old.review || (!!old.data && next.draft?.token !== old.data.draft?.token)),
          }))
          if (mutation && typeof BroadcastChannel !== "undefined") {
            try {
              const channel = new BroadcastChannel("cm-rewards")
              channel.postMessage("refresh")
              channel.close()
            } catch {
              /* Focus still reconciles when channels are unavailable. */
            }
          }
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
        if (seq.current === id) {
          writing.current = false
          if (queued.current) {
            queued.current = false
            void request()
          } else setBusy(false)
        }
      }
      return false
    },
    [account, claim, generation, scope, tableToken]
  )
  const active = useRef<typeof load | undefined>(undefined)
  const invalidate = useCallback(() => {
    active.current = undefined
    seq.current++
    queued.current = writing.current = false
  }, [])
  useEffect(() => {
    if (!scope) return
    active.current = load
    const refresh = () => { if (!document.hidden) { active.current=load; void load() } }
    let channel: BroadcastChannel | undefined
    try {
      channel = new BroadcastChannel("cm-rewards")
      channel.onmessage = refresh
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
      channel?.close()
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
      void load()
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
