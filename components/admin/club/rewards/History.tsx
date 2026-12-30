import { formatPercent } from "@/features/storefront/i18n/benefits"
import { Button } from "@/components/ui/button"
import { rewardText } from "@/features/admin/i18n/reward-library"
import type { Word } from "@/features/admin/i18n/administration"
import { values, type View } from "../view"
import { useDisplay } from "../Customers"
import s from "./rewards.module.css"

export function Issuance({ data, go, query }: View) {
  const { l, w, date, money } = useDisplay(data),
    t = rewardText(l)
  const val = (key: string) => String(query[key] ?? "")
  const heads = [t("customer"), w("reward"), t("origin"), w("status"), t("day"), w("expires")]
  return (
    <section className={s.root}>
      <h2>{t("history")}</h2>
      <div className={s.tabs}>
        <Button variant="ghost" onClick={() => go({ section: "rewards" })}>
          {t("library")}
        </Button>
        <strong>{t("history")}</strong>
      </div>
      <form onSubmit={(e) => go({ section: "history", ...values(e) })}>
        <div className={s.filters}>
          <label>
            {t("customer")}
            <input type="search" name="q" maxLength={100} defaultValue={val("q")} />
          </label>
          <label>
            {w("reward")}
            <select name="definition" defaultValue={val("definition")}>
              <option value="">{w("all")}</option>
              {data.offers
                .filter((o) => o.latest)
                .map((o) => (
                  <option value={o.definition} key={o.id}>
                    {o.labels?.[l] || w(o.kind as Word)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {w("status")}
            <select name="state" defaultValue={val("state")}>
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
                  "restored",
                ] as const
              ).map((k) => (
                <option key={k} value={k}>
                  {k === "restored" ? t(k) : w(k)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("origin")}
            <select name="origin" defaultValue={val("origin")}>
              <option value="">{w("all")}</option>
              {(["manual", "campaign", "stamp", "birthday", "points"] as const).map((k) => (
                <option value={k} key={k}>
                  {w(k)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("day")}
            <input
              type="date"
              name="day"
              min="0001-01-01"
              max={data.config.today}
              defaultValue={val("day")}
            />
          </label>
          <div className={s.row}>
            <Button type="submit">{t("apply")}</Button>
            <Button type="button" variant="ghost" onClick={() => go({ section: "history" })}>
              {t("clear")}
            </Button>
          </div>
        </div>
      </form>
      {!data.grants.length ? (
        !Number(query.page) && <p>{w("empty")}</p>
      ) : (
        <table className={s.history} aria-label={t("history")}>
          <thead>
            <tr>
              {heads.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.grants.slice(0, 20).map((g) => (
              <tr key={g.id}>
                <td data-label={heads[0]}>
                  <bdi>{g.full_name}</bdi>
                </td>
                <td data-label={heads[1]}>
                  <strong>
                    <bdi>{g.labels?.[l] || w(g.kind as Word)}</bdi>
                  </strong>
                  <small>
                    {w(g.kind as Word)} ·{" "}
                    {g.kind === "fixed" ? (
                      money(g.value)
                    ) : g.value ? (
                      formatPercent(Number(g.value), l)
                    ) : (
                      <>
                        {g.target_name?.[l]} {w(g.extras ? "extras" : "base")}
                      </>
                    )}
                  </small>
                  {Number(g.minimum) > 0 && (
                    <small>
                      {t(g.value ? "min" : "unit")} · {money(g.minimum)}
                    </small>
                  )}
                  {g.maximum && (
                    <small>
                      {t("cap")} · {money(g.maximum)}
                    </small>
                  )}
                </td>
                <td data-label={heads[2]}>{w(g.origin as Word)}</td>
                <td data-label={heads[3]}>
                  <span className={s.badge}>{w(g.state as Word)}</span>
                  {g.restored && <small>{t("restored")}</small>}
                  {g.replaced && <small>{w("replaced")}</small>}
                </td>
                <td data-label={heads[4]}>
                  {date(g.created_at)}
                  {g.starts !== g.created_at && (
                    <small>
                      {w("first")} · {date(g.starts)}
                    </small>
                  )}
                </td>
                <td data-label={heads[5]}>{date(String(Number(g.expires_at) - 1))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
