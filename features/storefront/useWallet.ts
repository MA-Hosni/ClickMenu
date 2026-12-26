import { useCallback, useEffect, useRef, useState } from "react"
import type { Award } from "../loyalty/wallet"
import { rewardQuote } from "../loyalty/quote"
import type { CartItem, MenuItem } from "../../lib/types"
import { reconcileDineInCart } from "./dine-in-order"

type Draft = { id: string; token: string; key: string; gross: number; discount: number; current: boolean }
type Data = { awards: Award[]; draft?: Draft }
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
  const data = result?.scope === scope ? result?.data : undefined
  const draft = data?.draft
  const load = useCallback(
    async (change?: object) => {
      if (!scope) return
      const id = ++seq.current
      setBusy(true)
      try {
        const response = await fetch("/api/club/wallet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account, claim, generation, tableToken, ...change }),
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        })
        if (response.status === 409 || response.status === 400) {
          if (seq.current === id)
            setResult((old) => ({ scope, review: true, data: old?.scope === scope ? old.data : undefined }))
          return
        }
        if (!response.ok) throw new Error()
        const next: Data = await response.json()
        if (seq.current === id) {
          setResult((old) => ({
            scope,
            data: next,
            review:
              !change &&
              old?.scope === scope &&
              (old.review || (!!old.data && next.draft?.token !== old.data.draft?.token)),
          }))
          if (change && typeof BroadcastChannel !== "undefined") {
            const channel = new BroadcastChannel("cm-rewards")
            channel.postMessage("refresh")
            channel.close()
          }
        }
      } catch {
        if (seq.current === id)
          setResult((old) => ({ scope, failed: true, data: old?.scope === scope ? old.data : undefined }))
      } finally {
        if (seq.current === id) setBusy(false)
      }
    },
    [account, claim, generation, scope, tableToken]
  )
  const invalidate = useCallback(() => {
    seq.current++
  }, [])
  useEffect(() => {
    if (!scope) return
    const refresh = () => void load()
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("cm-rewards") : null
    if (channel) channel.onmessage = refresh
    window.addEventListener("focus", refresh)
    refresh()
    return () => {
      invalidate()
      channel?.close()
      window.removeEventListener("focus", refresh)
    }
  }, [invalidate, load, scope])
  const awards = data?.awards ?? []
  const { lines, valid } = reconcileDineInCart(cart, menu)
  const items = valid
    ? lines.map((l) => ({
        id: JSON.stringify([l.entry.itemId, [...l.entry.optionIds].sort()]),
        product: l.entry.itemId,
        category: l.item!.category,
        quantity: l.entry.quantity,
        unit: l.unitPriceMillimes!,
        extras: l.unitPriceMillimes! - l.item!.price,
      }))
    : []
  const choices = awards.flatMap((award) => {
    if (!["available", "restored"].includes(award.state) && !(award.state === "held" && draft?.id === award.id)) return []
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
      draft.discount === c.bill.discount &&
      draft.gross === c.bill.gross
  )
  const failed = result?.scope === scope && (result?.failed || result?.review)
  return {
    awards,
    choices,
    selected,
    draft,
    busy,
    failed,
    loaded: !!data,
    blocked:
      !!scope && (busy || (!!draft && (!selected || failed)) || (!!result?.review && result.scope === scope)),
    refresh: () => load({}),
    choose: (choice?: (typeof choices)[number]) =>
      load({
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
