import { useState } from "react"
import { PendingValue } from "../layout/PendingValue"
import { formatPercent } from "@/features/storefront/i18n/benefits"
import { Button } from "@/components/ui/button"
import { useAdmin } from "@/features/admin/AdminProvider"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import { club } from "@/features/storefront/i18n/club"
import { formatTndPrice } from "@/lib/money"
import { customerText } from "@/features/admin/i18n/customers"
import c from "./customers/customers.module.css"
import { type View, values } from "./view"
import s from "./workspace.module.css"

export function useDisplay(data?: { config: {zone: string}; tiers: Pick<View["data"]["tiers"][number], "rank" | "presentation">[] }) {
  const { uiLanguage: l, saved } = useAdmin()
  const w = dictionary(l),
    t = club[l]
  const money = (n: string | number | null) =>
    n === null ? "—" : formatTndPrice(Number(n), l)
  const date = (n: string | null, zone = data?.config.zone) =>
    n
      ? new Date(Number(n)).toLocaleString(l, {
          timeZone: zone,
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—"
  const tier = (i: number) =>
    data?.tiers.find((x) => x.rank === i)?.presentation?.names[l] ??
    [t.member, t.silver, t.gold][i]
  return { l, w, money, date, tier, saved }
}
export function History({ data, query, go, save, loading }: Omit<View, "data"> & {data?: View["data"]; loading: boolean}) {
  const { l, w, date, money } = useDisplay(data)
  const t = customerText(l)
  // Keep only user-entered values when hard expiry removes the authorized rows.
  // Workspace keys this component by the exact query and guards navigation.
  const [drafts, setDrafts] = useState<Record<string, { reward: string; reason: string }>>({})
  return (
    <>
      <div className={c.history}>
        <h2>{w("history")}</h2>
        {query.origin === "points" && (
          <Button
            variant="outline"
            onClick={() => go({ section: "history", member: query.member })}
          >
            {w("points")} ×
          </Button>
        )}
        <label>
          {w("filter")}
          <select
            value={query.state ?? ""}
            onChange={(e) => go({ ...query, state: e.target.value, page: "0" })}
          >
            <option value="">{w("all")}</option>
            {(
              [
                "available",
                "held",
                "spent",
                "void",
                "expired",
                "upcoming",
                "target",
              ] as const
            ).map((k) => (
              <option key={k} value={k}>
                {w(k)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading && <HistoryLoading />}
      {data && !Number(query.page) && !data.grants.length && <p>{w("empty")}</p>}
      {data && data.grants.slice(0, 20).map((g) => (
        <article className={c.grant} key={g.id}>
          <div>
            <strong>{g.labels?.[l] ?? w(g.kind as Word)}</strong>
            <p>
              {w(g.origin as Word)}{" "}
              {g.milestone != null && (
                <>
                  {" "}
                  · {g.milestone} {w("points")}
                </>
              )}
            </p>
          </div>
          <div>
            <span className={c.tag}>
              {g.state === "available" ? t("available") : w(g.state as Word)}
            </span>
            {g.state === "spent" && (g.redeemed && g.visit ? (
              <>
                <small>
                  {t("redeemed")} · {date(g.redeemed)} <bdi dir="ltr">#{g.visit.slice(0, 8)}</bdi>
                </small>
                {query.member && (
                  <Button variant="outline" size="sm" data-redemption={g.id}
                    onClick={() => go({section:"visits",member:query.member,visit:g.visit!,redemption:g.id})}>
                    {t("viewVisit")}
                  </Button>
                )}
              </>
            ) : <small>{t("missingVisit")}</small>)}
          </div>
          <p>
            {w(g.kind as Word)} {g.target_name?.[l]}{" "}
            {g.kind === "fixed"
              ? money(g.value)
              : g.value
                ? formatPercent(Number(g.value), l)
                : g.extras
                  ? w("extras")
                  : w("base")}{" "}
            {Number(g.minimum) > 0 && (
              <>
                {" "}
                · {w("minimum")} {money(g.minimum)}
              </>
            )}{" "}
            {g.maximum && (
              <>
                {" "}
                · {w("maximum")} {money(g.maximum)}
              </>
            )}
          </p>
          <small>
            {t("issued")} {date(g.created_at)}
            {g.starts !== g.created_at && (
              <>
                {" "}
                · {w("first")} {date(g.starts)}
              </>
            )}
            <br />
            {w("expires")} {date(String(Number(g.expires_at) - 1),g.zone ?? data.config.zone)}
          </small>
          {g.replaced && <strong>{w("replaced")}</strong>}
          {query.member && g.replaceable && !g.replaced && (
            <details open={drafts[g.id] ? true : undefined}>
              <summary>{w("replace")}</summary>
              <p>{w("replacement")}</p>
              <form
                data-edit=""
                onChange={event => {
                  const form = new FormData(event.currentTarget)
                  const draft = { reward: String(form.get("reward") ?? ""), reason: String(form.get("reason") ?? "") }
                  setDrafts(current => ({...current, [g.id]: draft}))
                }}
                className={s.grid}
                onSubmit={(e) => {
                  const b = values(e)
                  const replacement = data.offers.find((o) => o.id === b.reward)
                  save(
                    { action: "replace", original: g.id, ...b },
                    [
                      g.full_name,
                      data.people[0].code,
                      g.labels?.[l],
                      replacement?.labels?.[l],
                      w("replacement"),
                      b.reason,
                    ].join(" · ")
                  )
                }}
              >
                <label>
                  {w("reward")}
                  <select name="reward" required defaultValue={drafts[g.id]?.reward ?? ""}>
                    <option value="">{w("choose")}</option>
                    {data.offers
                      .filter((o) => o.enabled && o.latest && !o.retired)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.labels?.[l]} · {w(o.kind as Word)}{" "}
                          {o.kind === "fixed"
                            ? money(o.value)
                            : o.kind === "percent"
                              ? formatPercent(Number(o.value), l)
                              : ""}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {w("reason")}
                  <input required maxLength={500} name="reason" defaultValue={drafts[g.id]?.reason} />
                </label>
                <Button type="submit">{w("replace")}</Button>
              </form>
            </details>
          )}
        </article>
      ))}
    </>
  )
}

export function HistoryLoading() {
  return (
    <div className={c.list} aria-busy="true">
      {[0,1,2].map(row => (
        <div key={row} className={c.entry}>
          <PendingValue width="w-40" />
          <PendingValue />
        </div>
      ))}
    </div>
  )
}
