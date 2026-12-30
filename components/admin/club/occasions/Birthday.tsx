import { customerText } from "@/features/admin/i18n/customers"
import { useState } from "react"
import { Cake, CalendarDays } from "lucide-react"
import { Button } from "@/components/ui/button"
import { occasionText } from "@/features/admin/i18n/occasions"
import {
  birthdayRange,
  anniversary,
  type WindowDraft,
} from "@/features/admin/club/birthday-window"
import type { Word } from "@/features/admin/i18n/administration"
import type { View } from "../view"
import { useRewards } from "../loyalty/Picker"
import { useDisplay } from "../Customers"
import { Benefit, RewardChoice } from "./RewardChoice"
import { Calendar, local } from "./Calendar"
import { Review } from "./Review"
import { Correction, Corrections } from "./Correction"
import s from "./occasions.module.css"

type Policy = View["data"]["policies"][number]
function windowOf(p?: Policy): WindowDraft {
  return {
    mode: p?.first_day ? "dates" : "relative",
    first: p?.first_day ?? "",
    last: p?.last_day ?? "",
    prior: String(p?.prior ?? 0),
    following: String(p?.following ?? 0),
  }
}
export function Birthday({ view }: { view: View }) {
  const { data, query, go } = view,
    {
      config,
      policies,
      detail,
      people: [person],
    } = data
  const { w, l, date } = useDisplay(data),
    t = occasionText(l),
    { get, available } = useRewards(view)
  const global = policies.find((p) => !p.member_id),
    personal = !!query.member
  const policy = personal ? policies.find((p) => p.member_id) : global
  const effective = personal ? (policy ?? global) : global
  const [editing, edit] = useState(personal)
  const [mode, setMode] = useState(
    personal && !policy ? "inherit" : policy?.reward ? "custom" : "off"
  )
  const [id, select] = useState(policy?.reward ?? "")
  const [draft, update] = useState(windowOf(policy))
  const [around, expand] = useState(!!(policy?.prior || policy?.following))
  const current = get(effective?.reward ?? "")
  const active = mode === "custom",
    inherited = mode === "inherit"
  const offer = active
    ? get(id)
    : inherited
      ? get(global?.reward ?? "")
      : undefined
  const rule = inherited ? windowOf(global) : draft
  const year = Number(config.today.slice(0, 4))
  const next = detail?.birthday.anniversary ?? year + "-06-15"
  // Show a still-open window after the birthday, including a December birthday in January.
  const candidates = personal
    ? [year - 1, year, year + 1].map((y) => anniversary(person.birthday, y))
    : [next]
  const day =
    candidates.find((d) => {
      const r = birthdayRange(d, rule)
      return (
        r &&
        d >= r.first &&
        d <= r.last &&
        config.today >= r.first &&
        config.today <= r.last
      )
    }) ??
    (rule.mode === "dates" && personal
      ? candidates.find(
          (d) =>
            d >= config.today &&
            d >= (rule.first ?? "") &&
            d <= (rule.last ?? "")
        )
      : undefined) ??
    (rule.mode === "dates" && !personal && rule.first ? rule.first : next)
  const range = birthdayRange(day, rule)
  const now =
    range &&
    day >= range.first &&
    day <= range.last &&
    config.today >= range.first &&
    config.today <= range.last
  const issued =
    detail?.annual
      .map((a) =>
        [
          a.year,
          w("granted"),
          a.labels?.[l] || w(a.kind as Word),
          a.state === "available"
            ? customerText(l)("available")
            : w(a.state as Word),
        ].join(" · ")
      )
      .join(" / ") ?? ""
  function change(patch: Partial<WindowDraft>) {
    update({ ...draft, ...patch })
    view.setChanged(true)
  }
  function choose(value: string) {
    setMode(value)
    view.setChanged(true)
  }
  const status = !effective
    ? t("unconfigured")
    : !effective.reward
      ? w("off")
      : !current || !available(current)
        ? t("unavailable")
        : effective.last_day && effective.last_day < config.today
          ? w("expired")
          : w("enabled")
  const terms = (d: WindowDraft) =>
    d.mode === "dates"
      ? [
          w("dates"),
          d.first && local(d.first, l),
          d.last && local(d.last, l),
        ].join(" · ")
      : Number(d.prior) || Number(d.following)
        ? w("prior") +
          " " +
          d.prior +
          " · " +
          w("following") +
          " " +
          d.following
        : t("only")
  const existing = (
    <>
      <strong>{status}</strong>
      {current && (
        <>
          <Benefit view={view} o={current} />
          <p>{terms(windowOf(effective))}</p>
        </>
      )}
    </>
  )
  const impact = (
    <>
      <p>{t("future")}</p>
      {personal ? (
        <p>{t("immediate")}</p>
      ) : (
        mode === "off" && <p>{t("stop")}</p>
      )}
    </>
  )
  const calendar = offer && (
    <Calendar day={day} range={range} l={l} personal={personal} />
  )
  if (query.correcting) return <Correction view={view} issued={issued} />
  if (!editing)
    return (
      <section className={s.banner}>
        <div>
          <h3>
            <Cake size={20} />
            {t("title")}
          </h3>
          <p>{t("intro")}</p>
          <small>{w("reminders")}</small>
        </div>
        <div>{existing}</div>
        <Button
          variant="outline"
          onClick={() => {
            edit(true)
            if (!policy) setMode("custom")
          }}
        >
          {t(policy ? "edit" : "setup")}
        </Button>
      </section>
    )
  return (
    <section className={s.layout}>
      <div className={s.stack}>
        <h3>
          <Cake size={20} />
          {t("title")}
        </h3>
        {personal ? (
          <fieldset className={s.modes} aria-label={t("title")}>
            {["inherit", "custom", "off"].map((key) => (
              <label key={key}>
                <input
                  type="radio"
                  name="policy"
                  checked={mode === key}
                  onChange={() => choose(key)}
                />
                {key === "inherit"
                  ? w("inherit")
                  : t(key === "custom" ? "personal" : "disable")}
              </label>
            ))}
          </fieldset>
        ) : (
          <label className={s.toggle}>
            <input
              type="checkbox"
              role="switch"
              checked={active}
              onChange={() => choose(active ? "off" : "custom")}
            />
            {t("on")}
          </label>
        )}
        {active ? (
          <RewardChoice
            view={view}
            value={id}
            choose={(v) => {
              select(v)
              view.setChanged(true)
            }}
          />
        ) : inherited ? (
          <>
            <p>{t("inherit")}</p>
            {!global?.reward ? (
              <strong>{global ? w("off") : t("unconfigured")}</strong>
            ) : (
              offer && (
                <>
                  <Benefit view={view} o={offer} />
                  <p>{terms(rule)}</p>
                </>
              )
            )}
          </>
        ) : (
          <p>{personal ? t("disabled") : t("stop")}</p>
        )}
        {active && (
          <>
            <fieldset className={s.modes}>
              <legend>{t("validity")}</legend>
              {(["only", "relative", "dates"] as const).map((k) => (
                <label key={k}>
                  <input
                    type="radio"
                    name="window"
                    checked={
                      (draft.mode === "dates"
                        ? "dates"
                        : around
                          ? "relative"
                          : "only") === k
                    }
                    onChange={() => {
                      expand(k === "relative")
                      change(
                        k === "only"
                          ? { mode: "relative", prior: "0", following: "0" }
                          : { mode: k }
                      )
                    }}
                  />
                  {k === "only" ? t("only") : w(k)}
                </label>
              ))}
            </fieldset>
            {draft.mode === "dates" ? (
              <>
                <div className={s.controls}>
                  {(["first", "last"] as const).map((k) => (
                    <label key={k}>
                      {w(k === "first" ? "first" : "lastDay")}
                      <input
                        type="date"
                        name={k}
                        value={draft[k]}
                        onChange={(e) => change({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <p>{t("fixed")}</p>
              </>
            ) : (
              around && (
                <>
                  <div className={s.controls}>
                    {(["prior", "following"] as const).map((k) => (
                      <label key={k}>
                        {w(k)}
                        <input
                          name={k}
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={3}
                          value={draft[k]}
                          onChange={(e) => change({ [k]: e.target.value })}
                        />
                      </label>
                    ))}
                  </div>
                  <div className={s.line}>
                    {["3", "7"].map((n) => (
                      <Button
                        variant="outline"
                        key={n}
                        onClick={() => change({ prior: n, following: n })}
                      >
                        ± {n}
                      </Button>
                    ))}
                  </div>
                </>
              )
            )}
          </>
        )}
        {active && !offer && !range && <p role="alert">{t("range")}</p>}
        {calendar}
        <div className={s.line}>
          <Review
            view={view}
            title={t("review")}
            confirm={w("publish")}
            disabled={
              !view.changed ||
              (active && (!range || !offer?.latest || !available(offer)))
            }
            body={{
              action: personal ? "override" : "birthday",
              mode: active ? rule.mode : mode,
              ...(active ? { ...rule, reward: id } : {}),
            }}
          >
            <small>
              {t("before")} · {personal && !policy ? w("inherit") : ""}
            </small>
            {existing}
            <hr />
            <strong>
              {t("after")} ·{" "}
              {inherited ? w("inherit") : active ? w("enabled") : w("off")}
            </strong>
            {offer ? (
              <>
                <Benefit o={offer} view={view} detail />
                <p>{terms(rule)}</p>
                {calendar}
              </>
            ) : (
              inherited && w("off")
            )}
            {rule.mode === "dates" && offer && <p>{t("fixed")}</p>}
            {issued && <p>{issued}</p>}
            {impact}
          </Review>
          <Button
            variant="outline"
            onClick={() =>
              go(
                personal
                  ? { section: "summary", member: query.member }
                  : { section: "rewards" }
              )
            }
          >
            {t("cancel")}
          </Button>
        </div>
      </div>
      <aside className={s.aside}>
        {personal && detail && (
          <>
            <strong>
              <bdi>{person.full_name}</bdi> · <bdi>{person.code}</bdi>
            </strong>
            <p>
              {w("birthday")} · <bdi>{local(person.birthday, l)}</bdi>
            </p>
            <p>
              {w("anniversary")} · <bdi>{local(next, l)}</bdi>
            </p>
            <p>
              {t("before")} · {status}
            </p>
            {detail.annual.map((a) => (
              <div className={s.record} key={a.year}>
                <strong>
                  {a.year} · {w("granted")} ·{" "}
                  {a.state === "available"
                    ? customerText(l)("available")
                    : w(a.state as Word)}
                </strong>
                <p>
                  <bdi>{a.labels?.[l] ?? w(a.kind as Word)}</bdi>
                </p>
                <small>
                  {w("expires")} ·{" "}
                  {date(String(Number(a.expires_at) - 1), a.zone)}
                </small>
              </div>
            ))}
            {now &&
              offer &&
              available(offer) &&
              !detail.annual.some(
                (a) => String(a.year) === day.slice(0, 4)
              ) && <p>{t("today")}</p>}
            <Button
              variant="outline"
              onClick={() => go({ ...query, correcting: true })}
            >
              {w("correct")}
            </Button>
          </>
        )}
        <CalendarDays size={20} />
        <p>{w("reminders")}</p>
        {impact}
        {personal && <Corrections view={view} />}
      </aside>
    </section>
  )
}
