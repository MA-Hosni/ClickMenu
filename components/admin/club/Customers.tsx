import { formatPercent } from "@/features/storefront/i18n/benefits"
import { Button } from "@/components/ui/button"
import { useAdmin } from "@/features/admin/AdminProvider"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import { club } from "@/features/storefront/i18n/club"
import { formatTndPrice } from "@/lib/money"
import { Card } from "@/components/customer/club/Card"
import { type View, values } from "./view"
import s from "./workspace.module.css"

export function useDisplay(data: View["data"]) {
  const { uiLanguage: l, saved } = useAdmin()
  const w = dictionary(l),
    t = club[l]
  const money = (n: string | number | null) => (n === null ? "—" : formatTndPrice(Number(n), l))
  const date = (n: string | null, zone = data.config.zone) =>
    n
      ? new Date(Number(n)).toLocaleString(l, {
          timeZone: zone,
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—"
  const tier = (i: number) =>
    data.tiers.find((x) => x.rank === i)?.presentation?.names[l] ?? [t.member, t.silver, t.gold][i]
  return { l, w, money, date, tier, saved }
}
export function Directory({ data, query, go }: View) {
  const { l, w, date, tier, money } = useDisplay(data)
  const val = (name: string) => String(query[name] ?? "")
  return (
    <>
      <form
        onSubmit={(e) =>
          go({ section: "customers", ...values(e), available: e.currentTarget.available.checked })
        }
      >
        <div className={s.grid}>
          <label>
            {w("search")}
            <input type="search" name="q" maxLength={160} defaultValue={val("q")} />
          </label>
          <label>
            {w("sort")}
            <select name="sort" defaultValue={val("sort")}>
              {(["recent", "name", "spend"] as const).map((k) => (
                <option key={k} value={k}>
                  {w(k)}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit">{w("find")}</Button>
        </div>
        <details
          open={
            ["joined", "last", "month", "rank", "stamps", "spend", "available"].some(
              (k) => !!query[k]
            ) || undefined
          }
        >
          <summary>{w("filter")}</summary>
          <div className={s.grid}>
            <label>
              {w("tier")}
              <select name="rank" defaultValue={val("rank")}>
                <option value="">{w("all")}</option>
                {data.tiers.map((x) => (
                  <option key={x.rank} value={x.rank}>
                    {tier(x.rank)}
                  </option>
                ))}
              </select>
            </label>
            {(["joined", "last", "month", "stamps", "spend"] as const).map((k) => (
              <label key={k}>
                {w(k)}
                <input
                  type={k === "joined" || k === "last" ? "date" : "number"}
                  min={k === "month" ? 1 : 0}
                  max={k === "month" ? 12 : undefined}
                  step={k === "spend" ? 0.001 : 1}
                  name={k}
                  defaultValue={val(k)}
                />
              </label>
            ))}
            <label>
              <input type="checkbox" name="available" defaultChecked={!!query.available} />
              {w("available")}
            </label>
            <Button variant="outline" type="button" onClick={() => go({ section: "customers" })}>
              {w("clear")}
            </Button>
          </div>
        </details>
      </form>
      {!data.people.length && <p>{w("empty")}</p>}
      {data.people.slice(0, 20).map((p) => (
        <Button
          variant="unstyled"
          className={s.row}
          key={p.id}
          onClick={() => go({ section: "summary", member: p.id })}
        >
          <span>
            <strong>
              <bdi>{p.full_name}</bdi>
            </strong>
            <small>
              <bdi>{p.email}</bdi> · <bdi>{p.phone}</bdi>
            </small>
          </span>
          <span>
            {tier(p.rank)}
            <small>
              <bdi>{p.code}</bdi>
            </small>
          </span>
          <span>
            <bdi>{money(p.spend)}</bdi>
            <small>
              {w("visits")} · {p.visits.toLocaleString(l)}
            </small>
          </span>
          <span>
            <small>{w("latest")}</small>
            <bdi>{date(p.latest)}</bdi>
          </span>
        </Button>
      ))}
    </>
  )
}
export function Profile({ data, query }: View) {
  const { l, w, date, tier, money, saved } = useDisplay(data)
  const p = data.people[0],
    d = data.detail
  if (!d) return null
  const { card, visits, mail } = d
  const finish = data.tiers.find((x) => x.rank === p.rank)?.presentation
  if (query.section === "summary")
    return (
      <>
        <div className={s.grid}>
          <div className={s.card}>
            <Card
              name={data.config.brand || saved.settings.name}
              language={l}
              timeZone={data.config.zone}
              tier={tier(p.rank)}
              finish={
                finish ?? { material: p.rank === 2 ? "obsidian" : p.rank === 1 ? "silver" : "ivory" }
              }
              profile={{
                fullName: p.full_name,
                phone: p.phone,
                email: p.email,
                code: p.code,
                language: l,
                birthday: p.birthday,
                createdAt: Number(p.created_at),
              }}
            />
          </div>
          <div>
            <h2>{tier(p.rank)}</h2>
            {p.effective!=null&&<p>{data.tiers[p.rank]?.archived?club[l].retained:club[l].rate} · {formatPercent(p.effective,l)}</p>}
            <bdi>{p.phone}</bdi>
            <p>
              {w("birthday")} · <bdi>{p.birthday}</bdi>
            </p>
            <p>
              {w("register")} · {date(p.created_at)}
            </p>
            <p>
              {w("language")} ·{" "}
              <bdi>{new Intl.DisplayNames(l, { type: "language" }).of(p.language)}</bdi>
            </p>
          </div>
        </div>
        <div className={s.grid}>
          {Object.entries({
            spend: money(p.spend),
            average: money(p.average),
            visits: p.visits,
            latest: date(p.latest),
          }).map(([k, v]) => (
            <div key={k}>
              <small>{w(k as Word)}</small>
              <strong>
                <bdi>{v}</bdi>
              </strong>
            </div>
          ))}
        </div>
        <h3>{w("stamp")}</h3>
        {card ? (
          <>
            <strong>
              <bdi>
                {card.credits} / {card.goal}
              </bdi>{" "}
              · {card.days ? <>{card.labels?.[l]} · {w("days")} {card.days}</> : w("pendingPrize")}
            </strong>
            <p>
              {w("minimum")} · {money(card.minimum)} · {w("daily")} {card.daily}
            </p>
            {card.deficit && <p>{w("deficit")}</p>}
          </>
        ) : (
          w("off")
        )}
        <h3>{w("available")}</h3>
        {data.grants.slice(0, 5).map((g) => (
          <p key={g.id}>
            {g.labels?.[l] ?? w(g.kind as Word)} · {w("expires")}{" "}
            {date(String(Number(g.expires_at) - 1))}
          </p>
        ))}
        {!data.grants.length && w("empty")}
        <h3>{w("frequent")}</h3>
        {d.frequent.map((f, i) => (
          <p key={i}>
            <bdi>{f.name}</bdi> × {f.n}
          </p>
        ))}
        {!d.frequent.length && w("empty")}
      </>
    )
  if (query.section === "visits")
    return visits.length
      ? visits.slice(0, 20).map((v) => (
          <article key={v.visit_id}>
            <strong>
              {date(v.created_at, v.zone)} · {w(v.kind as Word)}
            </strong>
            <small>
              #{v.visit_id.slice(-8)} · {v.labels?.[l] ?? (v.bps ? formatPercent(v.bps, l) : "")}
            </small>
            {v.items.map((i, j) => (
              <p key={j}>
                {i.quantity} × <bdi>{i.name}</bdi> {i.options.map((o) => o.name).join(", ")}
              </p>
            ))}
            <div className={s.grid}>
              {(["gross", "discount", "net", "tender", "reversed"] as const).map((k) => (
                <span key={k}>
                  <small>{w(k)}</small>
                  <bdi>{money(v[k])}</bdi>
                </span>
              ))}
            </div>
          </article>
        ))
      : w("empty")
  if (query.section === "mail")
    return mail.length
      ? mail.slice(0, 20).map((m, i) => (
          <article key={i}>
            {date(m.created_at)} · {w(m.purpose as Word)} · {w(m.status as Word)}
          </article>
        ))
      : w("empty")
  return null
}
export function History({ data, query, go, save }: View) {
  const { l, w, date, money } = useDisplay(data)
  return (
    <>
      <h2>{w("history")}</h2>
      <label>
        {w("filter")}
        <select
          value={query.state ?? ""}
          onChange={(e) => go({ ...query, state: e.target.value, page: "0" })}
        >
          <option value="">{w("all")}</option>
          {(["available", "held", "spent", "void", "expired", "upcoming", "target"] as const).map(
            (k) => (
              <option key={k} value={k}>
                {w(k)}
              </option>
            )
          )}
        </select>
      </label>
      {!data.grants.length && <p>{w("empty")}</p>}
      {data.grants.slice(0, 20).map((g) => (
        <article key={g.id}>
          <strong>
            <bdi>{g.full_name}</bdi> · {g.labels?.[l] ?? w(g.kind as Word)}
          </strong>
          <p>
            {w(g.origin as Word)} · {w(g.state as Word)} {g.visit && "#" + g.visit.slice(-8)}
          </p>
          <p>
            {w(g.kind as Word)} {g.target_name?.[l]}{" "}
            {g.kind === "fixed"
              ? money(g.value)
              : g.value
                ? formatPercent(Number(g.value), l)
                : g.extras
                  ? w("extras")
                  : w("base")}{" "}
            · {money(g.minimum)} – {money(g.maximum)}
          </p>
          <small>
            {date(g.created_at)} · {w("first")} {date(g.starts)} · {w("expires")}{" "}
            {date(String(Number(g.expires_at) - 1))}
          </small>
          {g.replaced && <strong>{w("replaced")}</strong>}
          {query.member && g.replaceable && !g.replaced && (
            <details>
              <summary>{w("replace")}</summary>
              <p>{w("replacement")}</p>
              <form
                data-edit=""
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
                  <select name="reward" required defaultValue="">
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
                  <input required maxLength={500} name="reason" />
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
