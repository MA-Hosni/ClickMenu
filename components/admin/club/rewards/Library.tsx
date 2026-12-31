import { formatPercent } from "@/features/storefront/i18n/benefits"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Archive, Copy, Ellipsis, Gift, History, Plus, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { draft, kinds, type Offer, type Kind } from "@/features/admin/club/reward-draft"
import { programText } from "@/features/admin/i18n/program"
import { rewardText } from "@/features/admin/i18n/reward-library"
import { pickText } from "@/lib/text"
import { useDisplay } from "../Customers"
import type { View } from "../view"
import { Creator, type Editor } from "./Creator"
import { icons, Preview } from "./Preview"
import s from "./rewards.module.css"

export function Library({ view, birthday }: { view: View; birthday: ReactNode }) {
  const { data, go, save } = view
  const { l, w, money, saved } = useDisplay(data),
    t = rewardText(l)
  const [editor, set] = useState<Editor>()
  const [detail, show] = useState<Offer>()
  const [query, search] = useState("")
  const [status, filter] = useState("")
  const [kind, type] = useState("")
  const [sort, order] = useState("name")
  const [limit, more] = useState(24)
  const [menu, open] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  const usage = new Map(data.usage.map((u) => [u.definition, u]))
  const all = data.offers.filter((o) => o.latest)
  const state = (o: Offer) =>
    !o.enabled
      ? "archived"
      : o.retired ||
          (o.target &&
            !saved.items.some(
              (i) => i.available && (o.kind === "dish" ? i.id === o.target : i.category === o.target)
            ))
        ? "unavailable"
        : "active"
  const name = (o: Offer) => o.labels?.[l] || t(o.kind as Kind)
  const count = (o: Offer) => Number(usage.get(o.definition)?.issued ?? 0)
  const visible = all
    .filter(
      (o) =>
        (!status || state(o) === status) &&
        (!kind || kind === o.kind) &&
        [name(o), o.labels?.en, o.labels?.fr, o.labels?.ar]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())
    )
    .sort((a, b) => (sort === "used" ? count(b) - count(a) : 0) || name(a).localeCompare(name(b), l))
  const clear = () => {
    search("")
    filter("")
    type("")
    more(24)
  }
  function enter(e?: Editor, o?: Offer) {
    previous.current = document.activeElement as HTMLElement
    open("")
    set(e)
    show(o)
    requestAnimationFrame(() => {
      root.current?.querySelector("h2")?.focus()
      root.current?.scrollIntoView({ block: "start" })
    })
  }
  function close() {
    if (editor) return view.switchEditor(leave)
    leave()
  }
  function leave() {
    set(undefined)
    show(undefined)
    requestAnimationFrame(() => {
      if (previous.current?.isConnected) previous.current.focus()
      else root.current?.focus()
    })
  }
  useEffect(() => {
    if (!menu) return
    const hide = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-reward-menu]")) open("")
    }
    document.addEventListener("pointerdown", hide)
    return () => document.removeEventListener("pointerdown", hide)
  }, [menu])
  function links(o: Offer) {
    const u = usage.get(o.definition)
    return (
      [u?.stamp && w("stamp"), u?.points && programText(l)("points"), u?.birthday && w("birthday"), u?.campaign && w("campaign")]
        .filter(Boolean)
        .join(" · ") || t("noLinks")
    )
  }
  function actions(o: Offer) {
    return (
      <>
        {o.enabled && (
          <Button variant="ghost" onClick={() => enter({ mode: "edit", offer: o })}>
            {w("edit")}
          </Button>
        )}
        <Button variant="ghost" onClick={() => enter({ mode: "duplicate", offer: o })}>
          <Copy />
          {t("duplicate")}
        </Button>
        {o.enabled ? (
          <Button
            variant="ghost"
            onClick={() => {
              open("")
              save(
                { action: "availability", definition: o.definition, enabled: false },
                [t("archive"), name(o), links(o), t("stop")].join("\n")
              )
            }}
          >
            <Archive />
            {t("archive")}
          </Button>
        ) : (
          <Button variant="outline" onClick={() => enter({ mode: "restore", offer: o })}>
            {t("restore")}
          </Button>
        )}
      </>
    )
  }
  const history = (o?: Offer) => go({ section: "history", definition: o?.definition })
  const create = (
    <Button onClick={() => enter({ mode: "create" })}>
      <Plus />
      {t("create")}
    </Button>
  )
  return (
    <div
      className={s.root}
      ref={root}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return
        if (menu) {
          root.current
            ?.querySelector<HTMLButtonElement>('[aria-expanded="true"][data-actions]')
            ?.focus()
          open("")
        } else if (editor || detail) close()
      }}
    >
      <div className={s.birthday} hidden={!!editor || !!detail}>
        {birthday}
      </div>
      {editor ? (
        <Creator editor={editor} close={close} view={view} />
      ) : detail ? (
        <>
          <Button variant="ghost" onClick={close}>
            {t("back")}
          </Button>
          <div className={s.layout}>
            <div>
              <h2 tabIndex={-1}>{name(detail)}</h2>
              <span className={s.badge}>{t(state(detail))}</span>
              <div className={s.row}>{actions(detail)}</div>
              <h3>{t("links")}</h3>
              <p>{links(detail)}</p>
              {usage.get(detail.definition)?.earlier && <p>{t("earlier")}</p>}
              <p>{t("editImpact")}</p>
              <div className={s.row}>
                {(["loyalty", "campaigns"] as const).map((k) => (
                  <Button key={k} variant="outline" onClick={() => go({ section: k })}>
                    {w(k)}
                  </Button>
                ))}
              </div>
              <dl className={s.list}>
                <div>
                  <dt>{t("issued")}</dt>
                  <dd>{count(detail)}</dd>
                </div>
                <div>
                  <dt>{t("manual")}</dt>
                  <dd>{usage.get(detail.definition)?.manual ?? 0}</dd>
                </div>
              </dl>
              <Button variant="outline" onClick={() => history(detail)}>
                <History />
                {t("history")}
              </Button>
            </div>
            <Preview d={{ ...draft(detail), target: detail.target ?? "" }} l={l} menu={saved} />
          </div>
        </>
      ) : (
        <>
          <div className={s.bar}>
            <h2 tabIndex={-1}>{w("rewards")}</h2>
            {create}
          </div>
          <div className={s.tabs}>
            <strong>{t("library")}</strong>
            <Button variant="ghost" onClick={() => history()}>
              <History />
              {t("history")}
            </Button>
          </div>
          {!all.length ? (
            <div className={s.empty}>
              <Gift size={32} />
              <h3>{t("first")}</h3>
              <p>{t("intro")}</p>
              <h4>{t("preset")}</h4>
              <div className={s.types}>
                {(["percent", "fixed", "category", "dish"] as const).map((k) => {
                  const Icon = icons[k]
                  return (
                    <Button
                      variant="unstyled"
                      key={k}
                      className={s.type}
                      onClick={() => enter({ mode: "create", preset: k })}
                    >
                      <Icon />
                      {k === "percent" ? "10%" : k === "fixed" ? money(5000) : t(k)}
                    </Button>
                  )
                })}
              </div>
            </div>
          ) : (
            <>
              {all.every((o) => !o.enabled) && <p>{t("onlyArchived")}</p>}
              <div className={s.filters}>
                <label>
                  <span className={s.row}>
                    <Search size={15} />
                    {t("find")}
                  </span>
                  <input type="search" value={query} onChange={(e) => search(e.target.value)} />
                </label>
                <label>
                  {t("status")}
                  <select value={status} onChange={(e) => filter(e.target.value)}>
                    <option value="">{w("all")}</option>
                    {(["active", "archived", "unavailable"] as const).map((k) => (
                      <option value={k} key={k}>
                        {t(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("kind")}
                  <select value={kind} onChange={(e) => type(e.target.value)}>
                    <option value="">{w("all")}</option>
                    {kinds.map((k) => (
                      <option value={k} key={k}>
                        {t(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("sort")}
                  <select value={sort} onChange={(e) => order(e.target.value)}>
                    <option value="name">{w("name")}</option>
                    <option value="used">{t("used")}</option>
                  </select>
                </label>
              </div>
              {(query || status || kind) && (
                <div className={s.row}>
                  <span role="status">
                    {t("results")} · {visible.length}
                  </span>
                  <Button variant="ghost" onClick={clear}>
                    {t("clear")}
                  </Button>
                </div>
              )}
              {!visible.length && <p>{t("none")}</p>}
              <div className={s.cards}>
                {visible.slice(0, limit).map((o) => {
                  const k = o.kind as Kind,
                    Icon = icons[k],
                    target = (k === "dish" ? saved.items : saved.categories).find(
                      (i) => i.id === o.target
                    )
                  return (
                    <article key={o.id} className={s.card}>
                      <div className={s.row}>
                        <span className={s.icon}>
                          <Icon size={21} />
                        </span>
                        <span className={s.badge} data-state={state(o)}>
                          {t(state(o))}
                        </span>
                        <div
                          className={s.more}
                          data-reward-menu=""
                          onBlur={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) open("")
                          }}
                        >
                          <Button
                            data-actions=""
                            variant="ghost"
                            aria-label={t("actions") + " · " + name(o)}
                            aria-expanded={menu === o.id}
                            onClick={() => open(menu === o.id ? "" : o.id)}
                          >
                            <Ellipsis />
                          </Button>
                          {menu === o.id && <div className={s.pop}>{actions(o)}</div>}
                        </div>
                      </div>
                      <h3>
                        <bdi>{name(o)}</bdi>
                      </h3>
                      <strong>
                        {k === "percent"
                          ? formatPercent(Number(o.value), l)
                          : k === "fixed"
                            ? money(o.value)
                            : t(k)}
                        {target && " · " + pickText(target.name, l)}
                      </strong>
                      <p>
                        {o.days} {t("days")}
                        {Number(o.minimum) > 0 &&
                          " · " + t(o.value ? "min" : "unit") + " " + money(o.minimum)}
                        {o.maximum && " · " + t("cap") + " " + money(o.maximum)}
                        {!o.value && " · " + w(o.extras ? "extras" : "base")}
                      </p>
                      <small>
                        {links(o)} {usage.get(o.definition)?.earlier && t("earlier")}
                      </small>
                      <div className={s.foot}>
                        <span>
                          {t("issued")} · {count(o)}
                        </span>
                        <Button variant="ghost" onClick={() => enter(undefined, o)}>
                          {t("details")}
                        </Button>
                      </div>
                    </article>
                  )
                })}
              </div>
              {visible.length > limit && (
                <Button variant="outline" onClick={() => more(limit + 24)}>
                  {w("next")}
                </Button>
              )}
            </>
          )}
        </>
      )}

    </div>
  )
}
