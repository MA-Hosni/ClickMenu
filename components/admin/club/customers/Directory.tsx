import { parseMajorUnits } from "@/lib/money"
import type { DirectoryData } from "@/features/admin/club/directory-read"
import { useEffect, useRef, useState } from "react"
import { ChevronRight, Search, SlidersHorizontal, Users, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import { metals } from "@/features/admin/club/terms"
import { customerText } from "@/features/admin/i18n/customers"
import { useDisplay } from "../Customers"
import { values, type View } from "../view"
import s from "./customers.module.css"

const filters = [
  "level",
  "joined",
  "last",
  "month",
  "spend",
  "stamps",
  "available",
] as const
function Updating({ label }: { label: string }) {
  const [visible, show] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => show(true), 300)
    return () => clearTimeout(timer)
  }, [])
  return visible ? <small role="status">{label}</small> : null
}

export function Directory({
  data: confirmed,
  query,
  go,
  text,
  setText,
  failed,
  refreshing,
  cooling,
  retry,
}: {
  text: string
  setText: (text: string) => void
  failed: boolean
  data?: DirectoryData
  refreshing: boolean
  cooling: boolean
  retry: () => void
} & Pick<View, "query" | "go">) {
  const waiting = !confirmed
  const data = confirmed ?? {
    config: { zone: "UTC", total: "" },
    people: [],
    tiers: [],
    next: null,
  }
  const { w, l, tier, money } = useDisplay(data),
    t = customerText(l)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const val = (key: string) => String(query[key] ?? "")
  const [draftLevel, setDraftLevel] = useState("")
  const missingLevel = !!draftLevel && !data.tiers.some(v => v.level === draftLevel)
  const active = filters.filter((k) => query[k] !== false && val(k) !== "")
  const apply = (patch: Record<string, unknown>) =>
    go({
      ...query,
      ...patch,
      previous: undefined,
      page: undefined,
      cursor: undefined,
    })
  const reset = () => go({ section: "customers", q: query.q, sort: query.sort })
  const month = (i: number) =>
    new Intl.DateTimeFormat(l, { month: "long" }).format(
      new Date(2024, i - 1, 1)
    )
  const level = data.tiers.find((v) => v.level === query.level)
  const names = {
    level: level ? tier(level.rank) : t("membership"),
    joined: w("joined") + " " + val("joined"),
    last: w("last") + " " + val("last"),
    month: w("month") + " · " + month(Number(query.month || 1)),
    spend: "≥ " + money(parseMajorUnits(val("spend").replace(",", "."))),
    stamps: w("stamps") + " ≥ " + val("stamps"),
    available: w("available"),
  }
  const hasPage = Number(query.page) > 0
  return (
    <div className={s.directory}>
      <div className={s.heading}>
        <h2>{w("customers")}</h2>
        {!waiting && <span>{Number(data.config.total).toLocaleString(l)}</span>}
        {refreshing && <Updating label={t("updating")} />}
      </div>
      <span role="status" className="sr-only">
        {!waiting && data.people.length > 0 && !hasPage && !data.next
          ? w("customers") + " · " + data.people.length.toLocaleString(l)
          : ""}
      </span>
      <div className={s.toolbar}>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            setText(text.trim())
            apply({ q: text.trim() })
          }}
        >
          <div className={s.search}>
            <Search size={18} aria-hidden />
            <input
              name="q"
              dir="auto"
              autoComplete="off"
              aria-label={w("search")}
              placeholder={w("search")}
              maxLength={160}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {(text || query.q) && (
              <Button
                type="button"
                variant="ghost"
                aria-label={t("clearSearch")}
                onClick={() => {
                  setText("")
                  apply({ q: "" })
                }}
              >
                <X />
              </Button>
            )}
          </div>
          <Button type="submit">{w("find")}</Button>
        </form>
        <Button
          variant="outline"
          ref={trigger}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => {
            setDraftLevel(val("level"))
            setOpen(true)
          }}
        >
          <SlidersHorizontal />
          {w("filter")}
          {!!active.length && <span>({active.length})</span>}
        </Button>
        <select
          aria-label={w("sort")}
          name="sort"
          value={(query.sort as string) || "recent"}
          onChange={(e) => apply({ sort: e.target.value })}
        >
          {(["recent", "name", "spend"] as const).map((k) => (
            <option key={k} value={k}>
              {k === "spend" ? t("highest") : w(k)}
            </option>
          ))}
        </select>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          dir={l === "ar" ? "rtl" : "ltr"}
          finalFocus={trigger}
          className={s.sheet}
          closeLabel={t("cancel")}
        >
          <SheetTitle className="pe-12">{w("filter")}</SheetTitle>
          <SheetDescription className="sr-only">
            {w("customersIntro")}
          </SheetDescription>
          <form
            onSubmit={(e) => {
              const form = values(e)
              if (waiting || missingLevel) return
              setOpen(false)
              apply({ ...form, available: !!form.available })
            }}
          >
            <label>
              {t("membership")}
              <select
                name="level"
                disabled={waiting}
                value={draftLevel}
                onChange={e => setDraftLevel(e.target.value)}
              >
                <option value="">{w("all")}</option>
                {missingLevel && <option value={draftLevel} disabled>{t("membership")}</option>}
                {data.tiers.map((v) => (
                  <option value={v.level} key={v.level}>
                    {tier(v.rank)}
                    {v.archived ? " · " + t("archived") : ""}
                  </option>
                ))}
              </select>
            </label>
            <h3>{t("activity")}</h3>
            {(["joined", "last"] as const).map((k) => (
              <label key={k}>
                {w(k)}
                <input name={k} type="date" defaultValue={val(k)} />
              </label>
            ))}
            <label>
              {w("month")}
              <select name="month" defaultValue={val("month")}>
                <option value="">{w("all")}</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {month(i + 1)}
                  </option>
                ))}
              </select>
            </label>
            <h3>{t("progress")}</h3>
            {(["spend", "stamps"] as const).map((k) => (
              <label key={k}>
                {t(k === "spend" ? "minimum" : "minStamps")}
                <input
                  name={k}
                  type="number"
                  step={k === "spend" ? 0.001 : 1}
                  min={0}
                  max={k === "spend" ? 9007199254740 : 2147483647}
                  defaultValue={val(k)}
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                name="available"
                defaultChecked={!!query.available}
              />
              {w("available")}
            </label>
            <footer>
              <Button type="submit" disabled={waiting || missingLevel}>{t("apply")}</Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => setOpen(false)}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setOpen(false)
                  reset()
                }}
              >
                {w("clear")}
              </Button>
            </footer>
          </form>
        </SheetContent>
      </Sheet>
      {!!active.length && (
        <div className={s.chips}>
          {active.map((k) => (
            <Button
              key={k}
              variant="secondary"
              onClick={() => apply({ [k]: undefined })}
            >
              <bdi>{names[k]}</bdi>
              <X />
            </Button>
          ))}
          <Button variant="ghost" onClick={reset}>
            {w("clear")}
          </Button>
        </div>
      )}
      {failed && (
        <div role="status" className="flex flex-wrap items-center gap-3">
          {t(cooling ? "cooldown" : waiting ? "failed" : "outdated")}
          <Button variant="outline" disabled={cooling} onClick={retry}>
            {w("retry")}
          </Button>
        </div>
      )}
      {waiting ? (
        failed ? null : (
          <div role="status">
            <span className="sr-only">{w("loading")}</span>
            <div aria-hidden className="motion-safe:animate-pulse">
              {Array.from({ length: 8 }, (_, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[auto_1fr] items-center gap-4 border-b border-admin-line py-5 sm:grid-cols-[auto_2fr_1fr_1fr_1fr_1fr]"
                >
                  <span className="size-10 rounded-full bg-muted" />
                  <div>
                    <div className="h-3 w-1/2 rounded bg-muted" />
                    <div className="mt-2 h-2 w-3/4 rounded bg-muted" />
                  </div>
                  {Array.from({ length: 4 }, (_, j) => (
                    <span
                      key={j}
                      className="h-3 rounded bg-muted max-sm:hidden"
                    />
                  ))}
                </div>
              ))}
              <div className="ms-auto mt-4 h-9 w-40 rounded bg-muted" />
            </div>
          </div>
        )
      ) : data.people.length ? (
        <table className={s.table}>
          <thead>
            <tr>
              {[
                t("customer"),
                t("membership"),
                w("spend"),
                w("visits"),
                w("latest"),
              ].map((v) => (
                <th scope="col" key={v}>
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.people.map((p) => {
              const v = data.tiers.find((x) => x.rank === p.rank)
              return (
                <tr key={p.id}>
                  <td>
                    <Button
                      variant="unstyled"
                      type="button"
                      data-customer=""
                      onClick={() => go({ section: "summary", member: p.id })}
                    >
                      <span className={s.avatar} aria-hidden>
                        {initials(p.full_name)}
                      </span>
                      <span>
                        <bdi>{p.full_name}</bdi>
                        <small dir="ltr">{p.email}</small>
                      </span>
                    </Button>
                  </td>
                  <td>
                    <span
                      className={s.dot}
                      style={{
                        background:
                          v?.presentation?.color ??
                          metals[
                            v?.presentation?.material ??
                              (p.rank === 1
                                ? "silver"
                                : p.rank === 2
                                  ? "champagne"
                                  : "ivory")
                          ],
                      }}
                    />
                    <bdi>{tier(p.rank)}</bdi>
                    <small>
                      {v?.archived ? t("archived") + " · " : ""}
                      <bdi dir="ltr">{p.code}</bdi>
                    </small>
                  </td>
                  <td>
                    <small>{w("spend")}</small>
                    <bdi>{money(p.spend)}</bdi>
                  </td>
                  <td>
                    <small>{w("visits")}</small>
                    {p.visits.toLocaleString(l)}
                  </td>
                  <td>
                    <ChevronRight aria-hidden size={17} />
                    <small>{w("latest")}</small>
                    <bdi>
                      {p.latest
                        ? new Date(Number(p.latest)).toLocaleDateString(l, {
                            timeZone: data.config.zone,
                            dateStyle: "medium",
                          })
                        : t("never")}
                    </bdi>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : hasPage ? null : (
        <div role="status" className={s.empty}>
          <Users size={28} />
          <p>
            {!Number(data.config.total)
              ? t("none")
              : query.q
                ? t("noMatch")
                : t("noFilter")}
          </p>
          <Button
            variant="outline"
            onClick={() =>
              !Number(data.config.total)
                ? go({ section: "settings" })
                : query.q
                  ? (setText(""), apply({ q: "" }))
                  : reset()
            }
          >
            {!Number(data.config.total)
              ? w("settings")
              : query.q
                ? t("clearSearch")
                : w("clear")}
          </Button>
        </div>
      )}
    </div>
  )
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => Array.from(x)[0])
    .join("")
    .toUpperCase()
}
