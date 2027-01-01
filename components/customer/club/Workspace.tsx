"use client"
import { Button } from "@/components/ui/button"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Menu } from "@base-ui/react/menu"
import { useTheme } from "next-themes"
import {
  CreditCard,
  Gift,
  History,
  House,
  LogOut,
  RefreshCw,
  Stamp,
  UserRound,
} from "lucide-react"
import { workspace } from "@/features/storefront/i18n/workspace"
import { club } from "@/features/storefront/i18n/club"
import { destinations, sectionName } from "@/features/storefront/member-reads"
import type { Language } from "@/lib/types"
import s from "./club.module.css"

const icons = {
  overview: House,
  card: CreditCard,
  rewards: Gift,
  history: History,
  profile: UserRound,
  stamps: Stamp,
}
type Section = (typeof destinations)[number]
function current() {
  return sectionName(new URLSearchParams(location.search).get("section"))
}
export function MemberPlaceholder({ language }: { language: Language }) {
  const t = workspace[language]
  return (
    <div className={s.workspace} role="status" aria-label={club[language].wait}>
      <nav aria-hidden="true" inert>
        {destinations.map((id) => {
          const Icon = icons[id]
          return (
            <a key={id} href={"?section=" + id} data-placeholder={id}>
              <Icon size={20} />
              {t[id]}
            </a>
          )
        })}
      </nav>
      <div className="my-4 min-w-0 motion-safe:animate-pulse" aria-hidden>
        <div className="mb-5 flex items-center justify-between">
          <span className="h-5 w-28 rounded bg-muted" />
          <span className="size-11 rounded-full bg-muted" />
        </div>
        <div className={s.overview}>
          <div className="grid justify-items-center gap-5">
            <span className="h-7 w-1/2 rounded bg-muted" />
            <span className="aspect-[1.586] w-full max-w-[30rem] rounded-3xl bg-muted" />
            <span className="h-11 w-44 rounded-full bg-muted" />
          </div>
          <div className="grid gap-6 py-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex justify-between">
                <span className="h-5 w-1/3 rounded bg-muted" />
                <span className="h-5 w-1/4 rounded bg-muted" />
              </div>
            ))}
            <span className="h-2 rounded-full bg-muted" />
          </div>
          <div className="flex items-center gap-4">
            <span className="size-12 rounded-full bg-muted" />
            <span className="h-10 w-2/3 rounded bg-muted" />
          </div>
          <div className="grid gap-3">
            {[1, 2, 3].map((i) => (
              <span key={i} className="h-4 rounded bg-muted" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function Workspace({
  language,
  fullName,
  stamps,
  logout,
  busy,
  refresh,
  revisit,
  children,
}: {
  language: Language
  fullName: string
  stamps: boolean
  logout: () => void
  busy: boolean
  refresh: () => void
  revisit: () => void
  children: (section: Section, dirty: (changed: boolean) => void) => ReactNode
}) {
  const t = workspace[language]
  const { theme, setTheme } = useTheme()
  const [selected, select] = useState(() =>
    typeof window === "undefined" ? ("overview" as const) : current()
  )
  const section = !stamps && selected === "stamps" ? "overview" : selected
  const [dirty, markDirty] = useState(false)
  const heading = useRef<HTMLDivElement>(null)
  const url = useRef("")
  const available = destinations.filter((id) => stamps || id !== "stamps")
  const confirmLeave = () => !dirty || window.confirm(t.discard)
  useEffect(() => {
    url.current = location.href
    function pop() {
      if (dirty && !window.confirm(t.discard)) {
        history.pushState(null, "", url.current)
        return
      }
      markDirty(false)
      url.current = location.href
      select(current())
      revisit()
      heading.current?.focus()
    }
    function unload(event: BeforeUnloadEvent) {
      if (dirty) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    function exit(event: MouseEvent) {
      if (
        (event.target as Element).closest?.('a[href="/menu"]') &&
        dirty &&
        !window.confirm(t.discard)
      ) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("popstate", pop)
    window.addEventListener("beforeunload", unload)
    document.addEventListener("click", exit, true)
    return () => {
      window.removeEventListener("popstate", pop)
      window.removeEventListener("beforeunload", unload)
      document.removeEventListener("click", exit, true)
    }
  }, [t, dirty, revisit])
  function go(id: Section) {
    if (section === id || !confirmLeave()) return
    markDirty(false)
    const next = new URL(location.href)
    next.searchParams.set("section", id)
    history.pushState(null, "", next)
    url.current = next.href
    select(id)
    revisit()
    window.scrollTo(0, 0)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  const initials = fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
  return (
    <div className={s.workspace}>
      <nav aria-label={club[language].card}>
        {available.map((id) => {
          const Icon = icons[id]
          return (
            <a
              key={id}
              data-section={id}
              data-club-visits={id === "history" ? "" : undefined}
              href={"?section=" + id}
              aria-current={section === id ? "page" : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return
                event.preventDefault()
                go(id)
              }}
            >
              <Icon aria-hidden size={20} />
              {t[id]}
            </a>
          )
        })}
      </nav>
      <div className={s.content}>
        <div className={s.bar} ref={heading} tabIndex={-1}>
          <strong>{t[section]}</strong>
          <Button
            variant="unstyled"
            type="button"
            aria-label={t.refresh}
            onClick={() => {
              if (confirmLeave()) refresh()
            }}
          >
            <RefreshCw size={17} />
          </Button>
          <Menu.Root>
            <Menu.Trigger
              data-account=""
              className={s.avatar}
              aria-label={t.profile}
            >
              {initials}
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner className="z-50" align="end" sideOffset={6}>
                <Menu.Popup
                  dir={language === "ar" ? "rtl" : "ltr"}
                  className="min-w-48 rounded-2xl border bg-background p-2 shadow-lg"
                >
                  <Menu.Item className={s.option} onClick={() => go("profile")}>
                    <UserRound size={18} />
                    {t.profile}
                  </Menu.Item>
                  <Menu.Group>
                    <Menu.GroupLabel className="block px-3 pt-2 text-sm text-muted-foreground">
                      {t.theme}
                    </Menu.GroupLabel>
                    <Menu.RadioGroup value={theme} onValueChange={setTheme}>
                      {(["system", "light", "dark"] as const).map((id) => (
                        <Menu.RadioItem
                          key={id}
                          className={s.option}
                          value={id}
                        >
                          {t[id]}
                          <Menu.RadioItemIndicator>✓</Menu.RadioItemIndicator>
                        </Menu.RadioItem>
                      ))}
                    </Menu.RadioGroup>
                  </Menu.Group>
                  <Menu.Item
                    disabled={busy}
                    className={s.option}
                    onClick={() => {
                      if (confirmLeave()) logout()
                    }}
                  >
                    <LogOut size={18} />
                    {club[language].logout}
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
        {children(section, markDirty)}
      </div>
    </div>
  )
}
