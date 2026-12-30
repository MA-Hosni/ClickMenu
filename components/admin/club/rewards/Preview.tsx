import {rewardLabel,formatPercent} from "@/features/storefront/i18n/benefits"
import { useState } from "react"
import { Gift, Percent, Ticket, Utensils, LayoutGrid, ChefHat } from "lucide-react"
import { terms, type Draft } from "@/features/admin/club/reward-draft"
import { rewardQuote, matches, type Reward } from "@/features/loyalty/quote"
import { rewardText } from "@/features/admin/i18n/reward-library"
import { rewards } from "@/features/storefront/i18n/rewards"
import { amount } from "@/features/admin/club/terms"
import { formatTndPrice } from "@/lib/money"
import { pickText } from "@/lib/text"
import type { Language, Catalog } from "@/lib/types"
import s from "./rewards.module.css"

export const icons = {
  percent: Percent,
  fixed: Ticket,
  dish: Utensils,
  category: LayoutGrid,
  choice: ChefHat,
}
export function valid(d: Draft) {
  try {
    return terms(d)
  } catch {
    return null
  }
}
function example(menu: Catalog, r: Reward | null, bill: string) {
  if (!r) return
  try {
    const item =
      r.value === null
        ? menu.items.find((i) => i.available && matches({ product: i.id, category: i.category }, r))
        : undefined
    if (r.value === null && !item) return
    const unit = item ? item.price : amount(bill)
    if (!unit) return
    const line = {
      id: "sample",
      unit,
      quantity: 1,
      product: item?.id ?? null,
      category: item?.category ?? null,
    }
    const quote = rewardQuote([line], r, item ? line.id : undefined)
    return { item, gross: unit, discount: quote?.discount ?? 0, net: quote?.net ?? unit }
  } catch {
    return
  }
}
export function Preview({ d, menu, l }: { d: Draft; menu: Catalog; l: Language }) {
  const [bill, setBill] = useState("50")
  const t = rewardText(l),
    a = rewards[l],
    money = (n: number) => formatTndPrice(n, l)
  const r = valid(d),
    q = example(menu, r, bill)
  const target = (d.kind === "dish" ? menu.items : menu.categories).find((i) => i.id === d.target)
  return (
    <aside
      tabIndex={-1}
      id="wallet-preview"
      className={s.preview}
      lang={l}
      dir={l === "ar" ? "rtl" : "ltr"}
    >
      <h3>{t("preview")}</h3>
      <div className={s.ticket}>
        <div className={s.row}>
          <Gift aria-hidden />
          <strong>
            <bdi>
              {r?.max ? rewardLabel(l,d.kind,r.value,r.max,target?.name[l]) : r?.value
                ? d.kind === "fixed"
                  ? money(r.value)
                  : formatPercent(r.value,l)
                : d.kind === "fixed" || d.kind === "percent"
                  ? t(d.kind)
                  : a[d.kind]}
            </bdi>
          </strong>
        </div>
        {d.names[l] && <bdi>{d.names[l]}</bdi>}
        {d.description[l] && (
          <p>
            <bdi>{d.description[l]}</bdi>
          </p>
        )}
        {target && <bdi>{pickText(target.name, l)}</bdi>}
        {d.kind !== "fixed" && d.kind !== "percent" && <p>{d.extras ? a.extras : a.base}</p>}
        {!!r?.min && (
          <p>
            {t(r.value ? "min" : "unit")} · {money(r.min)}
          </p>
        )}
        {!!r?.max && (
          <p>
            {t("cap")} · {money(r.max)}
          </p>
        )}
        {r && (
          <small>
            {r && d.days} {t("days")}
          </small>
        )}
      </div>
      <details open>
        <summary>{t("example")}</summary>
        {d.kind === "percent" || d.kind === "fixed" ? (
          <label>
            {t("bill")}
            <input inputMode="decimal" value={bill} onChange={(e) => setBill(e.target.value)} />
          </label>
        ) : (
          <small>{t("baseOnly")}</small>
        )}
        {q ? (
          <dl className={s.list}>
            {q.item && (
              <div>
                <dt>{pickText(q.item.name, l)}</dt>
                <dd>{money(q.gross)}</dd>
              </div>
            )}
            <div>
              <dt>{t("discount")}</dt>
              <dd>{money(q.discount)}</dd>
            </div>
            <div>
              <dt>{t("pays")}</dt>
              <dd>{money(q.net)}</dd>
            </div>
          </dl>
        ) : (
          <p>{t("incomplete")}</p>
        )}
      </details>
    </aside>
  )
}
