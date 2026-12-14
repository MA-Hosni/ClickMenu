"use client";

import { Button } from "@/components/ui/button";

import Link from "next/link";
import { ArrowUpRight, LayoutList, X } from "lucide-react";
import type { Language } from "../../../lib/types";
import { useAdmin } from "../../../features/admin/AdminProvider";

const languages: { id: Language; label: string }[] = [
  { id: "en", label: "English" },
  { id: "fr", label: "Français" },
  { id: "ar", label: "العربية" },
];

export default function AdminHeader({
  navigationOpen,
  onNavigationToggle,
}: {
  navigationOpen: boolean;
  onNavigationToggle: () => void;
}) {
  const { uiLanguage, setDashboardLanguage, t } = useAdmin();

  return (
    <header className="min-h-16 flex flex-wrap items-center justify-between p-[0_34px_0_25px] text-admin-muted text-[0.8125rem] [@media(max-width:900px)]:p-[0_22px] [@media(max-width:900px)]:justify-start [@media(max-width:900px)]:gap-3 [@media(max-width:640px)]:p-[0_15px]!">
      <Button variant="unstyled"
        type="button"
        className="hidden bg-none border-0 [@media(max-width:900px)]:grid [@media(max-width:900px)]:place-items-center [@media(max-width:900px)]:size-11"
        onClick={onNavigationToggle}
        aria-label={navigationOpen ? t.closeNavigation : t.openNavigation}
        aria-expanded={navigationOpen}
      >
        {navigationOpen ? <X size={20} /> : <LayoutList size={20} />}
      </Button>
      <span className="[@media(max-width:900px)]:hidden">{t.workspace}</span>
      <label className="ms-auto min-w-0 me-2">
        <span className="sr-only">{t.dashboardLanguage}</span>
        <select
          className="max-w-full min-h-11 border-0 bg-none text-inherit text-[0.8125rem] cursor-pointer"
          value={uiLanguage}
          onChange={(event) =>
            setDashboardLanguage(event.target.value as Language)
          }
        >
          {languages.map((language) => (
            <option key={language.id} value={language.id}>
              {language.label}
            </option>
          ))}
        </select>
      </label>
      <Link
        className="flex gap-2 items-center min-h-11 [@media(max-width:900px)]:ms-0"
        href="/"
      >
        {t.backToCafe} <ArrowUpRight size={14} />
      </Link>
    </header>
  );
}
