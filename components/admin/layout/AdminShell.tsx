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
  const { uiLanguage, user } = useAdmin()
  const routeSection = pathname.split("/")[2]
  const section: AdminSection = sections.includes(routeSection as AdminSection)
    ? (routeSection as AdminSection)
    : "menu"

  const authenticated = user && routeSection !== "login"
  return (
    <div
      className="admin-shell min-h-screen bg-admin-paper text-admin-ink font-sans text-[0.875rem] leading-normal"
      data-sidebar={authenticated ? (collapsed ? "rail" : "expanded") : undefined}
      data-admin-root
      lang={uiLanguage}
      dir={uiLanguage === "ar" ? "rtl" : "ltr"}
    >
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
