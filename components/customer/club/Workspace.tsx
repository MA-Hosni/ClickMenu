"use client"
import { clubTraversal } from "@/lib/club-traversal"
import { Button } from "@/components/ui/button"
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  CreditCard,
  Gift,
  History,
  House,
  RefreshCw,
  Stamp,
  UserRound,
} from "lucide-react"
import { workspace } from "@/features/storefront/i18n/workspace"
import { club } from "@/features/storefront/i18n/club"
import { destinations, sectionName } from "@/features/storefront/member-reads"
import type { Language } from "@/lib/types"
import s from "./club.module.css"

const loadAccountMenu = () => import("./AccountMenu")
type AccountMenuComponent = typeof import("./AccountMenu").default
function preloadAccountMenu() {
  void loadAccountMenu().catch(() => {
    // Activation retries an unsuccessful speculative download.
  })
}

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
// As in the admin Club, prefer an actual navigation index and stamp our
// entries for engines without the Navigation API. Never guess a missing delta.
function position() {
  const nav = (
    window as Window & { navigation?: { currentEntry?: { index: number } } }
  ).navigation
  const native = nav?.currentEntry?.index
  const valid = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
  if (valid(native)) return native
  const saved = history.state?.memberPosition
  return valid(saved) ? saved : undefined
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
  const [AccountMenu, setAccountMenu] = useState<AccountMenuComponent | null>()
  function activate() {
    if (AccountMenu !== undefined) return
    // Keep the original button while downloading. Mount the resolved menu
    // directly so a Suspense fallback cannot delay the first interaction.
    setAccountMenu(null)
    void loadAccountMenu().then(
      (module) => setAccountMenu(() => module.default),
      () => setAccountMenu(undefined)
    )
  }
  const [selected, select] = useState(() =>
    typeof window === "undefined" ? ("overview" as const) : current()
  )
  const section = !stamps && selected === "stamps" ? "overview" : selected
  const [dirty, markDirty] = useState(false)
  const heading = useRef<HTMLDivElement>(null)
  const cursor = useRef({ index: 0, url: "" })
  const undo = useRef(false)
  const available = destinations.filter((id) => stamps || id !== "stamps")
  const confirmLeave = () => !dirty || window.confirm(t.discard)
  const mark = useCallback((index: number) => {
    history.replaceState(
      { ...history.state, memberPosition: index },
      "",
      location.href
    )
    cursor.current = { index, url: location.href }
  }, [])
  useLayoutEffect(() => {
    if (!cursor.current.url) mark(position() ?? history.length - 1)
    function pop(event: PopStateEvent) {
      const outside = location.pathname !== "/club"
      if (outside && !dirty) return
      const previous = cursor.current
      const destination = position()
      if (undo.current && previous.url === location.href) {
        undo.current = false
        return
      }
      if (location.href.split("#")[0] === previous.url.split("#")[0]) {
        mark(destination ?? previous.index + 1)
        return
      }
      if (dirty && (undo.current || !window.confirm(t.discard))) {
        // Traversal already moved the browser. Keep the router on the live
        // editor. Let listeners see the return to its original entry.
        event.stopImmediatePropagation()
        const delta =
          destination === undefined ? undefined : previous.index - destination
        if (delta) {
          undo.current = true
          history.go(delta)
        } else {
          // An unmarked same-document entry has no provable direction.
          // Preserve the draft and the forward stack without guessing.
          undo.current = false
          history.replaceState(history.state, "", previous.url)
        }
        return
      }
      undo.current = false
      markDirty(false)
      if (outside) return
      mark(destination ?? history.length - 1)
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
        !event.defaultPrevented && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey &&
        (event.target as Element).closest?.('a[href="/menu"]') &&
        dirty &&
        !window.confirm(t.discard)
      ) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    clubTraversal.handle = pop
    window.addEventListener("beforeunload", unload)
    document.addEventListener("click", exit, true)
    return () => {
      if (clubTraversal.handle === pop) delete clubTraversal.handle
      window.removeEventListener("beforeunload", unload)
      document.removeEventListener("click", exit, true)
    }
  }, [t, dirty, revisit, mark])
  function go(id: Section) {
    if (section === id || !confirmLeave()) return
    markDirty(false)
    const next = new URL(location.href)
    next.searchParams.set("section", id)
    // Keyboard activation may precede the first passive effect. Stamp the
    // entry we are leaving before pushing a destination in fallback engines.
    if (!cursor.current.url) mark(position() ?? history.length - 1)
    const index = cursor.current.index + 1
    history.pushState({ memberPosition: index }, "", next)
    cursor.current = { index: position() ?? index, url: next.href }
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
  const accountButton = (
    <Button
      variant="unstyled"
      data-account=""
      className={s.avatar}
      aria-label={t.profile}
      aria-haspopup="menu"
      aria-expanded={false}
      aria-busy={AccountMenu === null}
      onPointerEnter={preloadAccountMenu}
      onFocus={preloadAccountMenu}
      onClick={activate}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault()
          activate()
        }
      }}
    >
      {initials}
    </Button>
  )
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
          {AccountMenu ? (
            <AccountMenu
              language={language}
              initials={initials}
              busy={busy}
              profile={() => go("profile")}
              logout={() => {
                if (confirmLeave()) logout()
              }}
            />
          ) : (
            accountButton
          )}
        </div>
        {children(section, markDirty)}
      </div>
    </div>
  )
}
