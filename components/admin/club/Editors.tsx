import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/customer/club/Card"
import type { Language, LocalizedText } from "@/lib/types"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import { club } from "@/features/storefront/i18n/club"
import { rewardQuote, type Reward } from "@/features/loyalty/quote"
import { formatMajorUnitsInput } from "@/lib/money"
import { amount, appearance } from "@/features/admin/club/terms"
import { useDisplay } from "./Customers"
import { type View, values } from "./view"
import s from "./workspace.module.css"

type Offer = View["data"]["offers"][number]
const languages = ["en", "fr", "ar"] as const
function localized(b: Record<string, string>, prefix: string) {
  return { en: b[prefix + "en"], fr: b[prefix + "fr"], ar: b[prefix + "ar"] }
}
function Translations({
  l,
  prefix,
  label,
  defaults,
}: {
  l: Language
  prefix: string
  label: "name" | "description" | "benefit"
  defaults?: LocalizedText
}) {
  return (
    <div className={s.grid}>
      {languages.map((k) => (
        <label key={k}>
          {dictionary(l)(label)} · {new Intl.DisplayNames(l, { type: "language" }).of(k)}
          <input
            dir={k === "ar" ? "rtl" : "ltr"}
            name={prefix + k}
            required={label === "name"}
            maxLength={label === "name" ? 64 : 240}
            defaultValue={defaults?.[k]}
          />
        </label>
      ))}
    </div>
  )
}
function major(n: string | null | undefined) {
  return n == null ? "" : formatMajorUnitsInput(Number(n))
}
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
function RewardEditor({ view, offer }: { view: View; offer?: Offer }) {
  const { w, l, saved, money } = useDisplay(view.data)
  const [kind, setKind] = useState(offer?.kind ?? "")
  const [filter, search] = useState("")
  const [draft, setDraft] = useState<Record<string, string>>({})
  const items =
    kind === "dish"
      ? saved.items.filter((i) => i.available)
      : saved.categories.filter((c) => saved.items.some((i) => i.available && i.category === c.id))
  const amountKind = kind === "percent" || kind === "fixed"
  const initialValue = offer?.value ? Number(offer.value) / (kind === "fixed" ? 1000 : 100) : undefined
  function preview() {
    try {
      if (!kind) return null
      const value = amountKind
        ? amount(draft.value ?? String(initialValue), kind === "fixed" ? 3 : 2)
        : null
      if (kind === "percent" && Number(value) > 10000) return null
      const target = draft.target ?? offer?.target ?? null
      if (!amountKind && kind !== "choice" && !target) return null
      const result = rewardQuote(
        [
          {
            id: "one",
            product: kind === "dish" ? target : "example",
            category: target,
            quantity: 2,
            unit: 12000,
            extras: 2000,
          },
        ],
        {
          kind: kind as Reward["kind"],
          value,
          target,
          extras: draft.kind ? !!draft.extras : !!offer?.extras,
          min: amount(draft.minimum ?? (major(offer?.minimum) || "0")),
          max: draft.maximum
            ? amount(draft.maximum)
            : draft.maximum === undefined && offer?.maximum
              ? Number(offer.maximum)
              : undefined,
        },
        amountKind ? undefined : "one"
      )
      return (
        <div className={s.preview}>
          {w("preview")}
          <p>
            {w("discount")} · {money(result?.discount ?? 0)} · {w("net")} ·{" "}
            {money(result?.net ?? 24000)}
          </p>
        </div>
      )
    } catch {
      return null
    }
  }
  return (
    <form
      data-edit="reward"
      onChange={(e) =>
        setDraft(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
      }
      onSubmit={(e) => {
        const b = values(e)
        view.save(
          {
            action: "reward",
            definition: offer?.definition,
            names: localized(b, "name"),
            description: localized(b, "description"),
            kind,
            value: b.value,
            enabled: !!b.enabled,
            extras: !!b.extras,
            target: b.target,
            minimum: b.minimum,
            maximum: b.maximum,
            days: b.days,
          },
          b["name" + l] + " · " + w(kind as Word)
        )
      }}
    >
      <h3>{w("draft")}</h3>
      <Translations l={l} prefix="name" label="name" defaults={offer?.labels} />
      <Translations
        l={l}
        prefix="description"
        label="description"
        defaults={offer?.labels?.description}
      />
      <div className={s.grid}>
        <label>
          {w("kind")}
          <select name="kind" required value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{w("choose")}</option>
            {(["percent", "fixed", "dish", "category", "choice"] as const).map((k) => (
              <option key={k} value={k}>
                {w(k)}
              </option>
            ))}
          </select>
        </label>
        {amountKind && (
          <Input
            key={kind}
            label={w(kind === "fixed" ? "fixed" : "rate")}
            name="value"
            value={offer?.kind === kind ? initialValue : undefined}
          />
        )}
        {(kind === "dish" || kind === "category") && (
          <>
            <label>
              {w("filterItems")}
              <input type="search" value={filter} onChange={(e) => search(e.target.value)} />
            </label>
            <label>
              {w(kind)}
              <select
                name="target"
                key={kind}
                required
                defaultValue={offer?.retired ? "" : (offer?.target ?? "")}
              >
                <option value="">{w("choose")}</option>
                {items
                  .filter((i) => i.name[l].toLowerCase().includes(filter.toLowerCase()))
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name[l]} {"price" in i ? money(Number(i.price)) : ""}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        <Input label={w("days")} integer name="days" value={offer?.days} />
        <Input label={w("minimum")} name="minimum" value={major(offer?.minimum ?? "0")} />
        <Input label={w("maximum")} name="maximum" optional value={major(offer?.maximum)} />
        {kind && !amountKind && (
          <label>
            <input type="checkbox" name="extras" defaultChecked={offer?.extras} />
            {w("extras")}
          </label>
        )}
        <label>
          <input type="checkbox" name="enabled" defaultChecked={offer?.enabled ?? true} />
          {w("enabled")}
        </label>
      </div>
      {preview()}
      <p>{w("issued")}</p>
      <Button type="submit">{w("publish")}</Button>
    </form>
  )
}
function Terms({ view, mode }: { view: View; mode: "gift" | "stamps" | "birthday" | "override" }) {
  const { data, save } = view
  const { w, l, money, saved: menu } = useDisplay(data)
  const { config, offers, policies } = data
  const personal = mode === "override"
  const policy = policies.find((p) => (personal ? !!p.member_id : !p.member_id))
  const global = policies.find((p) => !p.member_id)
  const stamps = mode === "stamps",
    gift = mode === "gift"
  const [choice, choose] = useState(
    gift
      ? "enabled"
      : stamps
        ? config.goal
          ? "enabled"
          : "off"
        : !policy && personal
          ? "inherit"
          : !policy?.reward
            ? "off"
            : policy.first_day
              ? "dates"
              : "relative"
  )
  const [selected, select] = useState(gift ? "" : ((stamps ? config.reward : policy?.reward) ?? ""))
  const [windowDraft, setWindow] = useState<Record<string, string>>({})
  const effective = choice === "inherit" ? global : policy
  const anniversary = personal ? data.detail?.birthday.anniversary : config.today
  function windowSummary() {
    if (
      !anniversary ||
      stamps ||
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
  const [goal, setGoal] = useState(String(config.goal ?? ""))
  const active = choice !== "off" && choice !== "inherit"
  const offer = offers.find((v) => v.id === (choice === "inherit" ? global?.reward : selected))
  const title = mode === "birthday" ? "global" : mode === "stamps" ? "stamp" : mode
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
        stamps ? goal + " " + w("stamps") : "",
        offer.labels?.[l],
        offer.labels?.description?.[l],
        w(offer.kind as Word),
        target,
        offer.kind === "fixed"
          ? money(offer.value)
          : offer.value
            ? Number(offer.value) / 100 + "%"
            : "",
        offer.value === null ? (offer.extras ? w("extras") : w("base")) : "",
        Number(offer.minimum) ? w("minimum") + " " + money(offer.minimum) : "",
        offer.maximum ? w("maximum") + " " + money(offer.maximum) : "",
        gift ? w("expires") + " " + end : stamps ? w("days") + " " + offer.days : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : stamps && active && !selected ? goal + " " + w("stamps") + " · " + w("pendingPrize") : ""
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
              {(stamps
                ? ["off", "enabled"]
                : personal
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
            <select required={!stamps} value={selected} onChange={(e) => select(e.target.value)}>
              <option value="">{stamps ? ({en:"Choose later",fr:"Choisir plus tard",ar:"اختيار لاحقًا"})[l] : w("choose")}</option>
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
        {active && stamps && (
          <>
            <label>
              {w("goal")}
              <input
                name="goal"
                type="number"
                min="1"
                required
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              />
            </label>
            <Input name="minimum" label={w("minimum")} value={major(config.minimum)} />
            <Input integer name="daily" label={w("daily")} value={config.daily} />
          </>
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
          {stamps && (
            <p>
              {w("minimum")} · <bdi>{windowDraft.minimum ?? major(config.minimum)}</bdi> · {w("daily")}{" "}
              <bdi>{windowDraft.daily ?? config.daily}</bdi>
            </p>
          )}
        </div>
      )}
      {windowSummary()}
      {active && !stamps && !offers.some((o) => o.latest && o.enabled && !o.retired) && <p>{w("needReward")}</p>}
      {!gift && <p>{w(stamps ? "frozen" : "reminders")}</p>}
      <Button type="submit" disabled={active && !(stamps && !selected) && (!offer?.latest || !offer.enabled || offer.retired)}>
        {w(gift ? "gift" : "publish")}
      </Button>
    </form>
  )
}
function Tiers({ view }: { view: View }) {
  const { data } = view
  const { w, l, saved, tier, money } = useDisplay(data)
  const [add, setAdd] = useState(false)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const rows = add
    ? [...data.tiers, { rank: data.tiers.length, bps: null, threshold: null, presentation: null }]
    : data.tiers
  function read(b: Record<string, string>, rank: number) {
    return {
      rank,
      names: localized(b, rank + "name"),
      benefits: localized(b, rank + "benefit"),
      material: b[rank + "material"],
      color: b[rank + "color"],
      threshold: b[rank + "threshold"],
      rate: b[rank + "rate"],
    }
  }
  return (
    <form
      data-edit=""
      onChange={(e) =>
        setDraft(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
      }
      onSubmit={(e) => {
        const b = values(e)
        view.save({ action: "tiers", tiers: rows.map((t) => read(b, t.rank)) }, w("permanent"))
      }}
    >
      <h2>{w("tiers")}</h2>
      <p>{w("permanent")}</p>
      {rows.map(({ rank: i, bps, threshold, presentation: p }) => {
        const base = ["member", "silver", "gold"][i] as "member" | "silver" | "gold"
        const defaults = p?.names ?? { en: club.en[base], fr: club.fr[base], ar: club.ar[base] }
        const material = p?.material ?? (i === 2 ? "obsidian" : i === 1 ? "silver" : "ivory")
        const current = read(draft, i)
        let finish = p ?? { material }
        try {
          finish = appearance({ ...current, material: current.material as typeof material })
        } catch {}
        return (
          <details key={i} open={bps === null ? true : undefined}>
            <summary>
              {tier(i) ?? w("addTier")}{" "}
              {bps !== null && " · " + money(threshold) + " · " + bps / 100 + "%"}
            </summary>
            <Translations l={l} label="name" prefix={i + "name"} defaults={defaults} />
            <Translations l={l} label="benefit" prefix={i + "benefit"} defaults={p?.benefits} />
            <div className={s.grid}>
              <label>
                {w("threshold")}
                <input
                  name={i + "threshold"}
                  required
                  readOnly={!i}
                  inputMode="decimal"
                  defaultValue={major(threshold)}
                />
              </label>
              <label>
                {w("rate")}
                <input
                  required
                  name={i + "rate"}
                  readOnly={bps !== null}
                  inputMode="decimal"
                  defaultValue={bps === null ? "" : bps / 100}
                />
              </label>
              <label>
                {w("appearance")}
                <select name={i + "material"} defaultValue={material}>
                  {(["ivory", "silver", "obsidian"] as const).map((k) => (
                    <option key={k} value={k}>
                      {w(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {w("color")}
                <input name={i + "color"} pattern="#[a-fA-F0-9]{6}" defaultValue={p?.color ?? ""} />
              </label>
            </div>
            <div className={s.card}>
              <Card
                name={data.config.brand || saved.settings.name}
                language={l}
                tier={current.names[l] || tier(i)}
                finish={finish}
              />
            </div>
          </details>
        )
      })}
      <div className={s.actions}>
        {!add && (
          <Button type="button" variant="outline" onClick={() => setAdd(true)}>
            {w("addTier")}
          </Button>
        )}
        <Button type="submit">{w("publish")}</Button>
      </div>
    </form>
  )
}
export function Editors(view: View) {
  const { data, query, go, save } = view
  const { w, l, saved, date, money } = useDisplay(data)
  const [reviewedGift, setReviewedGift] = useState<string>()
  const [edit, setEdit] = useState("")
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
    case "loyalty":
      return (
        <>
          <Terms view={view} mode="stamps" />
          <Tiers view={view} />
        </>
      )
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
                {last.kind === "fixed" ? money(last.value) : last.value ? Number(last.value) / 100 + "%" : ""}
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
      return (
        <>
          <div className={s.actions}>
            <Button
              onClick={() => {
                if (edit !== "new" && view.switchEditor()) setEdit("new")
              }}
            >
              {w("add")}
            </Button>
            <Button variant="outline" onClick={() => go({ section: "history" })}>
              {w("history")}
            </Button>
          </div>
          {!data.offers.some(v => v.latest) && !edit && <p>{w("firstReward")}</p>}
          {edit === "new" && <RewardEditor view={view} />}
          {data.offers
            .filter((v) => v.latest)
            .map((v) => (
              <article key={v.id}>
                <strong>
                  {v.labels?.[l]} · {w(v.kind as Word)}
                </strong>
                <p>
                  {w(v.retired ? "target" : v.enabled ? "enabled" : "off")} · {w("days")} {v.days}
                </p>
                <div className={s.actions}>
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (edit !== v.id && view.switchEditor()) setEdit(v.id)
                    }}
                  >
                    {w("edit")}
                  </Button>
                  {v.enabled && (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        save(
                          { action: "availability", definition: v.definition, enabled: false },
                          w("issued")
                        )
                      }
                    >
                      {w("withdraw")}
                    </Button>
                  )}
                </div>
                {edit === v.id && <RewardEditor view={view} offer={v} />}
              </article>
            ))}
          <Terms view={view} mode="birthday" />
        </>
      )
    default:
      return null
  }
}
