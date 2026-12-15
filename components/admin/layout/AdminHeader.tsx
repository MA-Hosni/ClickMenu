"use client"

import AdminAccount from "../auth/AdminAccount"
import { Coffee } from "lucide-react"
import type { Language } from "../../../lib/types"
import { useAdmin } from "../../../features/admin/AdminProvider"

const languages: { id: Language; label: string }[] = [
  { id: "en", label: "English" },
  { id: "fr", label: "Français" },
  { id: "ar", label: "العربية" },
]

export default function AdminHeader({ authenticated }: { authenticated: boolean }) {
  const { uiLanguage, setDashboardLanguage, t, catalog } = useAdmin()
  return (
    <header className="flex min-h-12 flex-wrap items-center gap-x-2 px-4 text-admin-muted lg:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 text-admin-ink font-semibold">
        <Coffee size={19} aria-hidden className="shrink-0 text-admin-accent" />
        <bdi className="truncate">{authenticated ? catalog.settings.name : "Click Menu."}</bdi>
      </div>
      <label className="min-w-0 max-w-[46%]">
        <span className="sr-only">{t.dashboardLanguage}</span>
        <select
          className="min-h-11 max-w-full cursor-pointer bg-transparent"
          value={uiLanguage}
          onChange={(e) => setDashboardLanguage(e.target.value as Language)}
        >
          {languages.map((language) => (
            <option key={language.id} value={language.id}>
              {language.label}
            </option>
          ))}
        </select>
      </label>
      {authenticated && <AdminAccount />}
    </header>
  )
}
