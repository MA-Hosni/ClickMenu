import { useState } from "react"
import {
  ArrowLeft,
  Copy,
  Gift,
  Cake,
  ChevronRight,
  Mail,
  Ticket,
  Stamp,
  Star,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/customer/club/Card"
import { formatPercent } from "@/features/storefront/i18n/benefits"
import { customerText } from "@/features/admin/i18n/customers"
import type { Word } from "@/features/admin/i18n/administration"
import { useDisplay } from "../Customers"
import type { View } from "../view"
import { initials } from "./Directory"
import { PendingValue } from "../../layout/PendingValue"
import s from "./customers.module.css"

export function Profile({
  loading,
  data,
  identity = data,
  query,
  go,
  back,
  returnToRewards,
}: Pick<View, "query" | "go"> & { loading: boolean; identity?: View["data"]; data?: View["data"]; back: () => void; returnToRewards: () => void }) {
  const { w, l, tier, date, money, saved } = useDisplay(data),
    t = customerText(l)
  const header = identity?.people[0]
  const designation = useDisplay(identity).tier
  const p = data?.people[0],
    d = data?.detail,
    member = header?.id
  const [feedback, setFeedback] = useState("")
  const open = (section: Word) => member && go({ section, member })
  const copy = (label: string, value: string) => (
    <Button
      className={s.copy}
      variant="unstyled"
      aria-label={t("copy") + " · " + label}
      title={t("copy") + " · " + label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setFeedback(label + " · " + t("copied"))
        } catch {
          setFeedback(t("copyError"))
        }
      }}
    >
      <bdi dir="ltr">{value}</bdi>
      <Copy size={14} />
    </Button>
  )
  const level = p && data?.tiers.find((x) => x.rank === p.rank)
  const next = p && data?.tiers.find((x) => !x.archived && x.rank > p.rank)
  const { points, finances, card } = d ?? {}
  const pct = (bps: number) => formatPercent(bps, l)
  const discount = p?.effective ?? level?.bps
  const amount = (kind:string, value:string | number | null) => kind === "fixed" ? money(value) : kind === "percent" ? pct(Number(value)) : ""
  const metrics = (entries: [string, string | number | undefined][]) => (
    <dl className={s.metrics}>
      {entries.map(([title, value]) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd>
            <bdi>{value ?? <PendingValue />}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  )
  return (
    <>
      <Button className={s.back} variant="unstyled" onClick={back}>
        <ArrowLeft />
        {t("back")}
      </Button>
      <div className={s.profile}>
        <div className={s.identity}>
          <span className={s.avatar} aria-hidden>
            {header && initials(header.full_name)}
          </span>
          <div>
            <h2 tabIndex={-1} data-profile={header ? "" : undefined}>
              <bdi>{header?.full_name ?? <PendingValue width="w-40" />}</bdi>
            </h2>
            <span>
              <bdi>{header && designation(header.rank)}</bdi>{header ? <> · {copy(w("code"), header.code)}</> : <PendingValue />}
            </span>
          </div>
        </div>
        <div className={s.actions}>
          <Button
            variant="outline"
            aria-pressed={query.section === "birthday"}
            disabled={!header}
            onClick={() => open("birthday")}
          >
            <Cake />
            {w("birthday")}
          </Button>
          <Button
            aria-pressed={query.section === "gift"}
            disabled={!header}
            onClick={() => open("gift")}
          >
            <Gift />
            {w("gift")}
          </Button>
        </div>
      </div>
      <div role="status" className={s.feedback}>
        {feedback}
      </div>
      <nav className={s.tabs} aria-label={header?.full_name ?? w("customers")}>
        {(["summary", "visits", "history", "mail"] as const).map((k) => (
          <Button
            key={k}
            variant="unstyled"
            aria-current={query.section === k ? "page" : undefined}
            disabled={!header}
            onClick={() => open(k)}
          >
            {w(k)}
          </Button>
        ))}
      </nav>
      {query.section === "summary" && (
        <div className={s.layout} aria-busy={loading}>
          <div className={s.main}>
            <div className={s.member}>
              {p && data ? <>
              <div className={s.card}>
                <Card
                  name={data.config.brand || saved.settings.name}
                  language={l}
                  timeZone={data.config.zone}
                  tier={tier(p.rank)}
                  finish={
                    level?.presentation ?? {
                      material:
                        p.rank === 2
                          ? "obsidian"
                          : p.rank === 1
                            ? "silver"
                            : "ivory",
                    }
                  }
                  profile={{
                    fullName: p.full_name,
                    code: p.code,
                    createdAt: Number(p.created_at),
                  }}
                />
              </div>
              <div>
                <h3>
                  {tier(p.rank)}{" "}
                  {level?.archived && (
                    <span className={s.tag}>{t("archived")}</span>
                  )}
                </h3>
                {level?.archived && <p>{t("unavailable")}</p>}
                {discount != null && (
                  <div className={s.discount}>
                    <strong>
                      <bdi>{pct(discount)}</bdi>
                    </strong>
                    {t("effective")}
                  </div>
                )}
                {level && discount != null && discount > level.bps && (
                  <p className={s.protect}>
                    {t("published")} · <bdi>{pct(level.bps)}</bdi>
                    <br />
                    {t("kept")}
                  </p>
                )}
                {next ? (
                  <>
                    <small>
                      <bdi>
                        {money(
                          Math.max(0, Number(next.threshold) - Number(p.spend))
                        )}
                      </bdi>{" "}
                      {t("until")} <bdi>{tier(next.rank)}</bdi> ·{" "}
                      {money(next.threshold)}
                    </small>
                    <progress
                      aria-label={tier(next.rank)}
                      value={Math.min(Number(next.threshold), Number(p.spend))}
                      max={Number(next.threshold)}
                    />
                  </>
                ) : (
                  <small>{t("top")}</small>
                )}
              </div>
              </> : <div className="aspect-[1.6] w-full rounded-xl bg-admin-skeleton" />}
            </div>
            {metrics([
              [w("spend"), p && money(p.spend)],
              [w("visits"), p?.visits.toLocaleString(l)],
              [w("average"), p && money(p.average)],
              [
                w("latest"),
                !p || !data ? undefined : p.latest
                  ? new Date(Number(p.latest)).toLocaleDateString(l, {
                      timeZone: data.config.zone,
                      dateStyle: "medium",
                    })
                  : t("never"),
              ],
            ])}
            {finances && (
              <details>
                <summary>{t("finance")}</summary>
                {metrics([
                  [t("collected"), money(finances.collected)],
                  [t("paid"), finances.paid],
                  [t("original"), money(finances.gross)],
                  [w("discount"), money(finances.discount)],
                  [w("reversed"), money(finances.reversed)],
                  [t("outstanding"), money(finances.outstanding)],
                ])}
                <small>{t("average")}</small>
              </details>
            )}
            <div className={s.loyalty}>
              <section>
                <h3>
                  <Star />
                  {w("points")}
                </h3>
                {!data && <PendingValue />}
                {points && (
                  <>
                    <strong>{Number(points.balance).toLocaleString(l)}</strong>
                    <small>
                      {t("bonus")} · {points.welcome}
                    </small>
                    <small>
                      {t("earning")} · {points.active ? points.rate : w("off")}
                    </small>
                    {points.active &&
                      (points.next ? (
                        <>
                          <progress
                            value={Number(points.balance)}
                            max={points.next.threshold}
                            aria-label={w("points")}
                          />
                          <p>
                            {t("remaining")} ·{" "}
                            {points.next.threshold - Number(points.balance)} —{" "}
                            {points.next.name?.[l] || w(points.next.kind as Word)}{" "}
                            {amount(points.next.kind, points.next.value)}
                          </p>
                        </>
                      ) : (
                        <p>{t("noNext")}</p>
                      ))}
                    {points.recover && (
                      <p>
                        {t("recover")} ·{" "}
                        {points.recover.threshold - Number(points.balance)}
                      </p>
                    )}
                    <Button
                      variant="link"
                      onClick={() =>
                        go({ section: "history", member, origin: "points" })
                      }
                    >
                      {t("milestones")} · {points.earned}
                      <ChevronRight />
                    </Button>
                  </>
                )}
              </section>
              <section>
                <h3>
                  <Stamp />
                  {w("stamp")}
                </h3>
                {!data ? <PendingValue /> : card ? (
                  <>
                    <strong>
                      {card.credits} / {card.goal}
                    </strong>
                    <small>
                      {t("left")} · {Math.max(0, card.goal - card.credits)}
                    </small>
                    <small>
                      {w("daily")} · {card.daily} · {w("minimum")} ·{" "}
                      {money(card.minimum)}
                    </small>
                    <progress
                      aria-label={w("stamp")}
                      value={Math.max(0, card.credits)}
                      max={card.goal}
                    />
                    <p>
                      {card.days ? (
                        <>
                          {card.labels?.[l]} · {w("days")} {card.days}
                        </>
                      ) : (
                        w("pendingPrize")
                      )}
                    </p>
                    {card.frozen && <small>{t("frozen")}</small>}
                    {card.deficit && <p>{w("deficit")}</p>}
                  </>
                ) : (
                  <p>{t("noCard")}</p>
                )}
              </section>
            </div>
          </div>
          <aside className={s.side}>
            <section>
              <h3>
                <Ticket />
                {w("available")}
              </h3>
              {!data && <PendingValue />}
              {data?.grants.slice(0, 4).map((g) => (
                <div className={s.reward} key={g.id}>
                  <strong>{g.labels?.[l] || w(g.kind as Word)}{" "}{amount(g.kind,g.value)}</strong>
                  <small>
                    {w(g.origin as Word)} · {w("expires")}{" "}
                    {date(String(Number(g.expires_at) - 1),g.zone ?? data.config.zone)}
                  </small>
                </div>
              ))}
              {data && !data.grants.length && <p>{t("noRewards")}</p>}
              <Button disabled={!p} variant="link" aria-label={w("all")+" · "+w("history")} onClick={() => open("history")}>
                {w("history")}
                <ChevronRight />
              </Button>
            </section>
            <section>
              <h3>{t("contact")}</h3>
              <dl className={s.contact}>
                {[
                  [t("phone"), p && copy(t("phone"), p.phone)],
                  [t("email"), p && copy(t("email"), p.email)],
                  [
                    w("birthday"),
                    p && <bdi key="b">
                      {new Date(p.birthday).toLocaleDateString(l, {
                        dateStyle: "long",
                        timeZone: "UTC",
                      })}
                    </bdi>,
                  ],
                  [w("register"), p && date(p.created_at)],
                  [
                    w("language"),
                    p && new Intl.DisplayNames(l, { type: "language" }).of(
                      p.language
                    ),
                  ],
                ].map(([key, value]) => (
                  <div key={String(key)}>
                    <dt>{key}</dt>
                    <dd>{p ? value : <PendingValue />}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section>
              <h3>{w("frequent")}</h3>
              {d?.frequent.map((f, i) => (
                <div className={s.dish} key={i}>
                  <bdi>{f.name}</bdi>
                  <bdi>× {f.n}</bdi>
                </div>
              ))}
              {d && !d.frequent.length && <p>{w("empty")}</p>}
            </section>
          </aside>
        </div>
      )}
      {query.section === "visits" && d && (
        <div className={s.list}>
          {query.redemption && (
            <Button variant="outline" onClick={returnToRewards}>
              {t("returnRewards")}
            </Button>
          )}
          {!Number(query.page) && !d.visits.length && <p role="status">{query.redemption ? t("missingVisit") : w("empty")}</p>}
          {d.visits.slice(0, 20).map((v) => (
            <details key={v.visit_id} open={query.redemption ? true : undefined}>
              <summary data-matched-visit={query.redemption ? "" : undefined}>
                <div className={s.entry}>
                  <div>
                    <bdi>{date(v.created_at, v.zone)}</bdi>{" "}
                    <bdi dir="ltr">#{v.visit_id.slice(0, 8)}</bdi>
                    <small>
                      {v.items
                        .slice(0, 2)
                        .map((i) => i.name)
                        .join(" · ")}
                      {v.items.length > 2 ? "…" : ""}
                    </small>
                  </div>
                  <span>
                    {Number(v.reversed) ? t("reversed") : w(v.kind as Word)}
                  </span>
                  <div>
                    <small>{t("collected")}</small>
                    <bdi>{money(v.collected)}</bdi>
                  </div>
                </div>
              </summary>
              {v.items.map((i, j) => (
                <div className={s.dish} key={j}>
                  <div>
                    {i.quantity} × <bdi>{i.name}</bdi>
                    <small>{i.options.map((o) => o.name).join(", ")}</small>
                  </div>
                  <bdi>
                    {money(i.net)}
                    {Number(i.discount) > 0 && (
                      <small>−{money(i.discount)}</small>
                    )}
                  </bdi>
                </div>
              ))}
              <p>
                {w("benefit")} · {v.labels?.[l] || (v.bps ? pct(v.bps) : v.rewardKind ? w(v.rewardKind as Word) : "—")}
              </p>
              {metrics([
                [w("gross"), money(v.gross)],
                [w("discount"), money(v.discount)],
                [w("net"), money(v.net)],
                [w("tender"), money(v.tender)],
                [w("reversed"), money(v.reversed)],
                [t("outstanding"), money(v.unresolved)],
              ])}
            </details>
          ))}
        </div>
      )}
      {query.section === "mail" && d && (
        <div className={s.list}>
          {!Number(query.page) && !d.mail.length && <p>{t("noMail")}</p>}
          {d.mail.slice(0, 20).map((m, i) => (
            <div key={i} className={s.entry}>
              <strong>
                <Mail aria-hidden />{" "}
                {m.purpose === "tier"
                  ? t("notice")
                  : m.purpose === "stamp"
                    ? t("stamps")
                    : w(m.purpose as Word)} · {w(m.status as Word)}
              </strong>
              <bdi>{date(m.created_at)}</bdi>
              <div>
                {m.attempts > 1 && (
                  <small>
                    {t("attempts")} · {m.attempts}
                  </small>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
