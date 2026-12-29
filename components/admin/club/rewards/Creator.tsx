import { useState, useRef } from "react"
import { Check, ChevronLeft } from "lucide-react"
import { amount } from "@/features/admin/club/terms"
import { Button } from "@/components/ui/button"
import DishPhoto from "@/components/customer/shared/DishPhoto"
import {
  changeType,
  draft,
  kinds,
  languages,
  type Kind,
  type Offer,
  type Draft,
} from "@/features/admin/club/reward-draft"
import { rewardText } from "@/features/admin/i18n/reward-library"
import { pickText } from "@/lib/text"
import { useDisplay } from "../Customers"
import type { View } from "../view"
import { Preview, valid, icons } from "./Preview"
import s from "./rewards.module.css"

export type Mode = "create" | "duplicate" | "edit" | "restore"
export type Editor = { mode: Mode; offer?: Offer; preset?: Kind }
export function Creator({ view, editor, close }: { view: View; editor: Editor; close: () => void }) {
  const { mode, offer, preset } = editor
  const { l, w, saved: menu, money } = useDisplay(view.data)
  const t = rewardText(l)
  const [lang, language] = useState(l)
  const [d, set] = useState(() =>
    preset
      ? { ...draft(), kind: preset, value: preset === "percent" ? "10" : preset === "fixed" ? "5" : "" }
      : draft(offer, mode === "duplicate")
  )
  const [filter, search] = useState("")
  const [limit, more] = useState(12)
  const [attempt, validate] = useState(false)
  const [min, requireMin] = useState(!!d.minimum)
  const [cap, requireCap] = useState(!!d.maximum)
  const alert = useRef<HTMLDivElement>(null)
  const update = (patch: Partial<Draft>) => set({ ...d, ...patch })
  const priced = d.kind === "percent" || d.kind === "fixed"
  const items = menu.items.filter((i) => i.available)
  const counts = new Map<string, number>()
  for (const i of items) counts.set(i.category, (counts.get(i.category) ?? 0) + 1)
  const options = d.kind === "dish" ? items : menu.categories.filter((c) => counts.has(c.id))
  const results = options.filter((i) =>
    Object.values(i.name).join(" ").toLowerCase().includes(filter.trim().toLowerCase())
  )
  const targeted = d.kind === "dish" || d.kind === "category"
  const selected = options.find((o) => o.id === d.target)
  function issue(key: "days" | "value" | "minimum" | "maximum") {
    const rate = key === "value" && d.kind === "percent"
    const message = t(key === "days" ? "dateHelp" : rate ? "rateHelp" : "amountHelp")
    try {
      const n = amount(d[key], key === "days" ? 0 : rate ? 2 : 3)
      return !n || (rate && n > 10000) || (key === "days" && n > 365000) ? message : ""
    } catch {
      return message
    }
  }
  const invalid =
    (priced && issue("value")) ||
    (min && issue("minimum")) ||
    (cap && issue("maximum")) ||
    (targeted && !selected && t("pick")) ||
    issue("days") ||
    (!valid(d) && t("invalid"))
  const missing = languages.find((k) => !d.names[k].trim())
  const label = mode === "edit" ? t("save") : mode === "restore" ? t("restore") : t("create")
  const impact = mode === "edit" ? t("editImpact") : mode === "restore" ? t("resume") : ""
  const numberField = (key: "value" | "days" | "minimum" | "maximum", title: string) => (
    <label>
      {title}
      <input
        aria-invalid={attempt && !!issue(key)}
        name={key}
        dir="ltr"
        maxLength={20}
        inputMode={key === "days" ? "numeric" : "decimal"}
        value={d[key]}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </label>
  )
  return (
    <>
      <div className={s.bar}>
        <Button variant="ghost" onClick={close}>
          <ChevronLeft className="rtl:rotate-180" />
          {t("back")}
        </Button>
        <Button variant="ghost" onClick={() => document.getElementById("wallet-preview")?.focus()}>
          {t("preview")}
        </Button>
      </div>
      <div className={s.layout}>
        <form
          data-edit="reward"
          className={s.form}
          onSubmit={(e) => {
            e.preventDefault()
            if (invalid || missing) {
              validate(true)
              if (missing) language(missing)
              requestAnimationFrame(() => alert.current?.focus())
              return
            }
            view.save(
              {
                ...d,
                action: "reward",
                definition: mode === "duplicate" ? undefined : offer?.definition,
                minimum: d.minimum || "0",
                enabled: true,
              },
              [label, d.names[l], impact].filter(Boolean).join("\n")
            )
          }}
        >
          <h2 tabIndex={-1}>
            {mode === "edit"
              ? w("edit") + " · " + offer?.labels?.[l]
              : mode === "duplicate"
                ? t("duplicate")
                : label}
          </h2>
          {impact && <p>{impact}</p>}
          <fieldset>
            <legend>{t("kind")}</legend>
            <div className={s.types}>
              {kinds.map((k) => {
                const Icon = icons[k]
                return (
                  <label key={k} className={s.type}>
                    <input
                      type="radio"
                      name="kind"
                      value={k}
                      checked={d.kind === k}
                      onChange={() => {
                        set(changeType(d, k))
                        search("")
                        requireMin(false)
                        requireCap(false)
                        more(12)
                      }}
                    />
                    <Icon aria-hidden />
                    <strong>{t(k)}</strong>
                    <small>{t(`${k}Hint`)}</small>
                    {d.kind === k && <Check className={s.tick} />}
                  </label>
                )
              })}
            </div>
          </fieldset>
          {priced && numberField("value", d.kind === "fixed" ? w("fixed") : t("value"))}
          {targeted && (
            <fieldset>
              <legend>{t(d.kind)}</legend>
              <label>
                {t("catalog")}
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => {
                    search(e.target.value)
                    more(12)
                  }}
                />
              </label>
              {selected && (
                <p>
                  <bdi>{pickText(selected.name, l)}</bdi> ✓
                </p>
              )}
              {!options.length ? <p>{t("empty")}</p> : !results.length ? <p>{w("empty")}</p> : null}
              <div className={s.options}>
                {results.slice(0, limit).map((i) => {
                  const item = "price" in i ? items.find((v) => v.id === i.id) : undefined
                  const cat = item && menu.categories.find((c) => c.id === item.category)
                  return (
                    <label className={s.option} key={i.id}>
                      <input
                        type="radio"
                        name="target"
                        value={i.id}
                        checked={d.target === i.id}
                        onChange={() => update({ target: i.id })}
                      />
                      {item && (
                        <DishPhoto
                          src={item.image}
                          alt=""
                          className="size-12 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <span>
                        <bdi>{pickText(i.name, l)}</bdi>
                        <small>
                          {item ? (
                            <>
                              {cat && pickText(cat.name, l)} · {money(item.price)}
                            </>
                          ) : (
                            t("matches") + " · " + counts.get(i.id)
                          )}
                        </small>
                      </span>
                    </label>
                  )
                })}
              </div>
              {results.length > limit && (
                <Button variant="outline" type="button" onClick={() => more(limit + 12)}>
                  {w("next")}
                </Button>
              )}
            </fieldset>
          )}
          <fieldset>
            <legend>{t("name")}</legend>
            <p>{t("translations")}</p>
            <div className={s.row}>
              {languages.map((k) => (
                <Button
                  key={k}
                  variant={lang === k ? "secondary" : "ghost"}
                  type="button"
                  aria-pressed={lang === k}
                  onClick={() => language(k)}
                >
                  {{ en: "English", fr: "Français", ar: "العربية" }[k]}{" "}
                  {d.names[k].trim() ? <Check /> : "*"}
                </Button>
              ))}
            </div>
            <label>
              {t("name")}
              <input
                name={"name" + lang}
                dir={lang === "ar" ? "rtl" : "ltr"}
                lang={lang}
                maxLength={64}
                aria-invalid={attempt && !d.names[lang].trim()}
                value={d.names[lang]}
                onChange={(e) => update({ names: { ...d.names, [lang]: e.target.value } })}
              />
            </label>
            <label>
              {t("optional")}
              <input
                name={"description" + lang}
                dir={lang === "ar" ? "rtl" : "ltr"}
                lang={lang}
                maxLength={240}
                value={d.description[lang]}
                onChange={(e) => update({ description: { ...d.description, [lang]: e.target.value } })}
              />
            </label>
          </fieldset>
          <div>
            {numberField("days", t("valid"))}
            <small>{t("duration")}</small>
          </div>
          <details className={s.conditions} open={min || cap || d.extras || undefined}>
            <summary>{t("conditions")}</summary>
            <label>
              <input
                type="checkbox"
                checked={min}
                onChange={(e) => {
                  requireMin(e.target.checked)
                  update({ minimum: "" })
                }}
              />
              {t(priced ? "min" : "unit")}
            </label>
            {min && numberField("minimum", w("minimum"))}
            <label>
              <input
                type="checkbox"
                checked={cap}
                onChange={(e) => {
                  requireCap(e.target.checked)
                  update({ maximum: "" })
                }}
              />
              {t("cap")}
            </label>
            {cap && numberField("maximum", w("maximum"))}
            {!priced && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={d.extras}
                    onChange={(e) => update({ extras: e.target.checked })}
                  />
                  {w("extras")}
                </label>
                <small>{t("extra")}</small>
              </>
            )}
          </details>
          {attempt && (invalid || missing) && (
            <div ref={alert} tabIndex={-1} role="alert" className="text-admin-error">
              {invalid} {missing && t("missing") + " · " + missing.toUpperCase()}
            </div>
          )}
          <div className={s.row}>
            <Button type="submit">{label}</Button>
            <Button type="button" variant="outline" onClick={close}>
              {t("cancel")}
            </Button>
          </div>
        </form>
        <Preview d={d} menu={menu} l={lang} />
      </div>
    </>
  )
}
