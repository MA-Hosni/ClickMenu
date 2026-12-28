"use client"

import { useState } from "react"
import type { ReactNode } from "react"
import { usePathname } from "next/navigation"
import { useAdmin } from "../../../features/admin/AdminProvider"
import SessionSync from "./SessionSync"
import AdminHeader from "./AdminHeader"
import AdminPageContent from "./AdminPageContent"
import "./admin-shell.css"
import AdminSidebar from "./AdminSidebar"
const sections = ["menu", "categories", "orders", "restaurant", "tables", "history", "club"] as const
type AdminSection = (typeof sections)[number]

export default function AdminShell({
  children,
  realtime,
}: {
  children: ReactNode
  realtime: boolean
}) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const { uiLanguage, user, loading, t } = useAdmin()
  const routeSection = pathname.split("/")[2]
  const section: AdminSection = sections.includes(routeSection as AdminSection)
    ? (routeSection as AdminSection)
    : "menu"

  const authenticated = user && routeSection !== "login"
  const reserveSidebar = loading && !user && routeSection !== "login"
  return (
    <div
      className="admin-shell min-h-screen bg-admin-paper text-admin-ink font-sans text-[0.875rem] leading-normal"
      data-sidebar={authenticated || reserveSidebar ? (collapsed ? "rail" : "expanded") : undefined}
      data-admin-root
      lang={uiLanguage}
      dir={uiLanguage === "ar" ? "rtl" : "ltr"}
    >
      {reserveSidebar && <div aria-hidden="true" className="hidden lg:block" />}
      {authenticated && (
        <a
          className="fixed top-0 start-4 z-100 -translate-y-full rounded-md bg-admin-surface p-3 font-semibold text-admin-ink focus:top-3 focus:translate-y-0 focus:outline-2 focus:outline-admin-accent print:hidden"
          href="#admin-content"
        >
          {t.skipContent}
        </a>
      )}
      {authenticated && (
        <AdminSidebar
          section={routeSection}
          collapsed={collapsed}
          toggle={() => setCollapsed((value) => !value)}
        />
      )}
      <div className="min-w-0">
        <AdminHeader authenticated={!!authenticated} />
        {authenticated && (
          <SessionSync
            realtime={realtime}
            orders={section === "orders"}
            hideRefresh={section === "history" || section === "restaurant" || section === "club"}
            menu={
              section === "restaurant" ||
              section === "club" ||
              section === "history" ||
              section === "menu" ||
              section === "categories"
            }
          />
        )}
        {routeSection === "login" ? (
          children
        ) : (
          <AdminPageContent section={section}>{children}</AdminPageContent>
        )}
      </div>
    </div>
  )
}
