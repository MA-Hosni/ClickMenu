import { formatPercent } from "@/features/storefront/i18n/benefits"
import { Designer } from "./loyalty/Designer"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import {Membership} from "./loyalty/Membership"
import type {Word} from "@/features/admin/i18n/administration"
import { Library } from "./rewards/Library"
import { useDisplay } from "./Customers"
import { type View, values } from "./view"
import s from "./workspace.module.css"

function Input({
  label,
  name,
  value,
  integer = false,
  optional = false,
}: {
  label: string
  name: string
  value?: string | number
  integer?: boolean
  optional?: boolean
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        defaultValue={value}
        dir="ltr"
        inputMode={integer ? "numeric" : "decimal"}
        required={!optional}
        pattern={integer ? "[0-9]+" : "[0-9]+([.,][0-9]{1,3})?"}
      />
    </label>
  )
}
function Terms({ view, mode }: { view: View; mode: "gift" | "birthday" | "override" }) {
  const { data, save } = view
  const { w, l, money, saved: menu } = useDisplay(data)
  const { config, offers, policies } = data
  const personal = mode === "override"
  const policy = policies.find((p) => (personal ? !!p.member_id : !p.member_id))
  const global = policies.find((p) => !p.member_id)
  const gift = mode === "gift"
  const [choice, choose] = useState(
    gift
      ? "enabled"
      : !policy && personal
          ? "inherit"
          : !policy?.reward
            ? "off"
            : policy.first_day
              ? "dates"
              : "relative"
  )
  const [selected, select] = useState(gift ? "" : (policy?.reward ?? ""))
  const [windowDraft, setWindow] = useState<Record<string, string>>({})
  const effective = choice === "inherit" ? global : policy
  const anniversary = personal ? data.detail?.birthday.anniversary : config.today
  function windowSummary() {
    if (
      !anniversary ||

      gift ||
      choice === "off" ||
      (choice === "inherit" && !effective?.reward)
    )
      return null
    const explicit = choice === "dates" || (choice === "inherit" && effective?.first_day)
    const draft = choice === "inherit" ? {} : windowDraft
    const dates = explicit
      ? [draft.first ?? effective?.first_day, draft.last ?? effective?.last_day]
      : [
          -Number(draft.prior ?? effective?.prior ?? 0),
          Number(draft.following ?? effective?.following ?? 0),
        ].map((n) => {
          const d = new Date(Date.parse(anniversary) + n * 86400000)
          return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : "—"
        })
    return (
      <p>
        {w("daysLabel")} · <bdi>{dates.join(" – ")}</bdi>
      </p>
    )
  }
  const active = choice !== "off" && choice !== "inherit"
  const offer = offers.find((v) => v.id === (choice === "inherit" ? global?.reward : selected))
  const title = mode === "birthday" ? "global" : mode
  const recipient = gift ? data.people[0].full_name + " · " + data.people[0].code : ""
  const end = offer
    ? new Date(Date.parse(config.today) + (offer.days - 1) * 86400000).toISOString().slice(0, 10)
    : ""
  const target = offer?.retired
    ? w("target")
    : offer?.target
      ? (offer.kind === "dish" ? menu.items : menu.categories).find((item) => item.id === offer.target)
          ?.name[l]
      : null
  const summary = offer
    ? [
        recipient,
        offer.enabled ? "" : w("off"),
        offer.labels?.[l],
        offer.labels?.description?.[l],
        w(offer.kind as Word),
        target,
        offer.kind === "fixed"
          ? money(offer.value)
          : offer.value
            ? formatPercent(Number(offer.value), l)
            : "",
        offer.value === null ? (offer.extras ? w("extras") : w("base")) : "",
        Number(offer.minimum) ? w("minimum") + " " + money(offer.minimum) : "",
        offer.maximum ? w("maximum") + " " + money(offer.maximum) : "",
        gift ? w("expires") + " " + end : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : ""
  return (
    <form
      data-edit=""
      onChange={(e) =>
        setWindow(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
      }
      onSubmit={(e) => {
        const b = values(e)
        save(
          {
            ...b, action: mode, mode: choice, enabled: active, reward: selected,
            previousGift: gift ? data.lastGift?.id : undefined,
          },
          gift && data.lastGift ? w("separateGift") + "\n" + summary : summary || w(title)
        )
      }}
    >
      <h2>{w(title)}</h2>
      <div className={s.grid}>
        {!gift && (
          <label>
            {w("status")}
            <select value={choice} onChange={(e) => choose(e.target.value)}>
              {(personal
                  ? ["inherit", "off", "relative", "dates"]
                  : ["off", "relative", "dates"]
              ).map((k) => (
                <option key={k} value={k}>
                  {w(k as Word)}
                </option>
              ))}
            </select>
          </label>
        )}
        {active && (
          <label>
            {w("reward")}
            <select required value={selected} onChange={(e) => select(e.target.value)}>
              <option value="">{w("choose")}</option>
              {offer && (!offer.latest || !offer.enabled || offer.retired) && (
                <option disabled value={offer.id}>
                  {offer.labels?.[l]} · {w(offer.enabled ? "edit" : "off")}
                </option>
              )}
              {offers
                .filter((v) => v.latest && v.enabled && !v.retired)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.labels?.[l] ?? w(v.kind as Word)} · {w(v.kind as Word)}
                  </option>
                ))}
            </select>
          </label>
        )}
        {choice === "relative" && (
          <>
            <Input name="prior" integer label={w("prior")} value={policy?.prior ?? 0} />
            <Input name="following" integer label={w("following")} value={policy?.following ?? 0} />
          </>
        )}
        {choice === "dates" && (
          <>
            <label>
              {w("first")}
              <input name="first" type="date" required defaultValue={policy?.first_day ?? ""} />
            </label>
            <label>
              {w("lastDay")}
              <input name="last" type="date" required defaultValue={policy?.last_day ?? ""} />
            </label>
          </>
        )}
      </div>
      {(active || choice === "inherit") && (
        <div className={s.preview} aria-live="polite">
          {summary || (choice === "inherit" ? w("off") : w("choose"))}
        </div>
      )}
      {windowSummary()}
      {active && !offers.some((o) => o.latest && o.enabled && !o.retired) && <p>{w("needReward")}</p>}
      {!gift && <p>{w("reminders")}</p>}
      <Button type="submit" disabled={active && (!offer?.latest || !offer.enabled || offer.retired)}>
        {w(gift ? "gift" : "publish")}
      </Button>
    </form>
  )
}
export function Editors(view: View) {
  const { data, query, save } = view
  const { w, l, saved, date, money } = useDisplay(data)
  const [reviewedGift, setReviewedGift] = useState<string>()
  switch (query.section) {
    case "settings":
      return (
        <form data-edit="" className={s.identity} onSubmit={(e) => save({ action: "brand", ...values(e) })}>
          <div><h2>{w("identity")}</h2><p id="brand-help">{w("identityHelp")}</p></div>
          <label>
            {w("brand")}
            <input
              name="brand"
              aria-describedby="brand-help"
              maxLength={64}
              defaultValue={data.config.brand ?? ""}
              placeholder={saved.settings.name}
            />
          </label>
          <Button type="submit">{w("publish")}</Button>
        </form>
      )
    case "loyalty": return <Designer view={view} levels={<Membership key={data.config.revision} view={view}/>}/>
    case "gift": {
      const last = data.lastGift
      return (
        <>
          {last && (
            <article>
              <h2>{w("lastGift")}</h2>
              <strong><bdi>{last.labels?.[l] ?? w(last.kind as Word)}</bdi></strong>
              <p>
                {date(last.created_at)} · {w(last.kind as Word)}{" "}
                {last.kind === "fixed" ? money(last.value) : last.value ? formatPercent(Number(last.value), l) : ""}
              </p>
            </article>
          )}
          <p>{w("giftRecovery")}</p>
          {last && reviewedGift !== last.id ? (
            <Button variant="outline" onClick={() => setReviewedGift(last.id)}>
              {w("separateGift")}
            </Button>
          ) : (
            <Terms view={view} mode="gift" />
          )}
        </>
      )
    }
    case "birthday":
      return (
        <>
          <p>
            {w("anniversary")} · <bdi>{data.detail?.birthday.anniversary}</bdi>{" "}
            {data.detail?.birthday.issued && w("granted")}
          </p>
          <Terms view={view} mode="override" />
          <h2>{w("correct")}</h2>
          <form
            data-edit=""
            className={s.grid}
            onSubmit={(e) => {
              const b = values(e)
              save({ action: "correct", ...b }, data.people[0].full_name + " · " + b.birthday)
            }}
          >
            <label>
              {w("birthday")}
              <input
                required
                name="birthday"
                type="date"
                max={data.config.today}
                defaultValue={data.people[0].birthday}
              />
            </label>
            <label>
              {w("reason")}
              <input name="reason" required maxLength={500} />
            </label>
            <Button type="submit">{w("correct")}</Button>
          </form>
          {!!data.detail?.corrections.length && (
            <>
              <h3>{w("corrections")}</h3>
              {data.detail.corrections.map((c) => (
                <article key={c.created_at}>
                  <bdi>
                    {c.before} → {c.after}
                  </bdi>{" "}
                  · <bdi>{c.reason}</bdi>
                </article>
              ))}
            </>
          )}
        </>
      )
    case "rewards":
      return <Library view={view} birthday={<Terms view={view} mode="birthday" />} />
    default:
      return null
  }
}
