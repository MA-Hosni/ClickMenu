"use client"

import Link from "next/link"
import { useLayoutEffect, useRef } from "react"
import {
  Coffee,
  History,
  LayoutList,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  Table2,
} from "lucide-react"
import { useAdmin } from "@/features/admin/AdminProvider"
import { workspace } from "@/features/admin/navigation"
import { Button } from "@/components/ui/button"

export default function AdminSidebar({
  section,
  collapsed,
  toggle,
}: {
  section: string
  collapsed: boolean
  toggle: () => void
}) {
  const { catalog, t, operationalReads, editorExitRef } = useAdmin()
  const nav = useRef<HTMLElement>(null)
  const active = workspace(section)
  const destinations = [
    { id: "tables", icon: Table2, label: operationalReads ? t.service.title : t.navTables },
    { id: "orders", icon: ReceiptText, label: t.navOrders },
    { id: "menu", icon: LayoutList, label: t.navMenu },
    { id: "history", icon: History, label: t.history.title },
    { id: "restaurant", icon: Settings, label: t.settings.title },
  ].filter((item) => operationalReads || item.id !== "history")
  useLayoutEffect(() => {
    const element = nav.current!
    const root = document.documentElement
    const measure = () => {
      const height =
        getComputedStyle(element).position === "fixed" ? element.getBoundingClientRect().height : 0
      root.style.setProperty("--admin-bar", height + "px")
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element, { box: "border-box" })
    return () => {
      observer.disconnect()
      root.style.removeProperty("--admin-bar")
    }
  }, [])
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose
  const hint = collapsed ? t.shell.expand : t.shell.collapse
  return (
    <aside className="admin-sidebar">
      <div className="admin-brand">
        <div className="flex items-center gap-2 font-semibold tracking-tight text-lg">
          <Coffee aria-hidden size={23} className="text-admin-accent" />
          Click Menu.
        </div>
        <bdi className="block mt-1 text-admin-muted text-sm [overflow-wrap:anywhere]">
          {catalog.settings.name}
        </bdi>
      </div>
      <Button
        type="button"
        variant="unstyled"
        className="admin-toggle"
        aria-controls="admin-nav"
        aria-expanded={!collapsed}
        aria-label={hint}
        onClick={toggle}
      >
        <Toggle size={20} className="rtl:-scale-x-100" />
        <span>{hint}</span>
      </Button>
      <nav ref={nav} id="admin-nav" aria-label={t.ownerNavigation}>
        {destinations.map(({ id, icon: Icon, label }) => {
          const href = "./" + id
          return (
            <Link
              key={id}
              href={href}
              prefetch={false}
              aria-label={label}
              aria-current={active === id ? "page" : undefined}
              onNavigate={(event) => {
                if (section === id) {
                  event.preventDefault()
                  return
                }
                if (editorExitRef.current) {
                  event.preventDefault()
                  editorExitRef.current(href)
                }
              }}
            >
              <Icon size={21} aria-hidden strokeWidth={active === id ? 2.4 : 1.75} />
              <span>{t.shell.wrap(label)}</span>
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
