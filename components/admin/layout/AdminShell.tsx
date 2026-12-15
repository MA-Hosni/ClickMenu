"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAdmin } from "../../../features/admin/AdminProvider";
import SessionSync from "./SessionSync";
import AdminHeader from "./AdminHeader";
import AdminPageContent from "./AdminPageContent";
import AdminSidebar from "./AdminSidebar";
const sections = ["menu", "categories", "orders", "restaurant", "tables", "history"] as const;
type AdminSection = (typeof sections)[number];

export default function AdminShell({ children, sessionSync, realtime }: { children: ReactNode; sessionSync: boolean; realtime: boolean }) {
  const pathname = usePathname();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const { uiLanguage } = useAdmin();
  const routeSection = pathname.split("/")[2];
  const section: AdminSection = sections.includes(routeSection as AdminSection)
    ? (routeSection as AdminSection)
    : "menu";

  return (
    <div
      className="min-h-screen bg-admin-paper grid grid-cols-[228px_minmax(0,1fr)] text-admin-ink font-sans text-[0.875rem] leading-normal [@media(max-width:1150px)]:grid-cols-[200px_minmax(0,1fr)] [@media(max-width:900px)]:block"
      data-admin-root
      lang={uiLanguage}
      dir={uiLanguage === "ar" ? "rtl" : "ltr"}
    >
      <AdminSidebar
        pathname={pathname}
        open={navigationOpen}
        onNavigate={() => setNavigationOpen(false)}
      />
      <div className="min-w-0">
        <AdminHeader
          navigationOpen={navigationOpen}
          onNavigationToggle={() => setNavigationOpen((open) => !open)}
        />
        {sessionSync && <SessionSync realtime={realtime} orders={section === "orders"} hideRefresh={section === "history" || section === "restaurant"} menu={section === "restaurant" || section === "history" || section === "menu" || section === "categories"} />}
        {routeSection === "login" ? (
          children
        ) : (
          <AdminPageContent section={section}>{children}</AdminPageContent>
        )}
      </div>
    </div>
  );
}
