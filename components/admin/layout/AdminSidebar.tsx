"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  ChevronRight,
  Coffee,
  History,
  LayoutList,
  ListOrdered,
  ReceiptText,
  Settings,
  Table2,
} from "lucide-react";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { cn } from "cn";
import AdminAccount from "../auth/AdminAccount";

const routes = [
  { href: "/admin/menu", key: "menu", icon: LayoutList },
  { href: "/admin/categories", key: "sections", icon: ListOrdered },
  { href: "/admin/orders", key: "orders", icon: ReceiptText },
  { href: "/admin/history", key: "history", icon: History },
  { href: "/admin/restaurant", key: "restaurant", icon: Settings },
  { href: "/admin/tables", key: "tables", icon: Table2 },
] as const;

function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .map((word) =>
      word
        .replace(/[^\p{L}\p{N}]/gu, "")
        .replace(/^ال(?=\p{L}{2})/u, "")
        .charAt(0),
    )
    .filter(Boolean);
  return (
    letters.length > 1 ? letters[0] + letters.at(-1) : letters[0] || "T"
  ).toLocaleUpperCase();
}

export default function AdminSidebar({
  pathname,
  open,
  onNavigate,
}: {
  pathname: string;
  open: boolean;
  onNavigate: () => void;
}) {
  const { user, catalog, t, operationalReads } = useAdmin();

  return (
    <aside
      className={cn(
        "flex flex-col overflow-y-auto gap-7 p-[25px_20px] sticky top-0 h-screen [@media(max-width:1150px)]:px-4",
        open
          ? "[@media(max-width:900px)]:fixed [@media(max-width:900px)]:inset-x-0 [@media(max-width:900px)]:top-16 [@media(max-width:900px)]:bottom-0 [@media(max-width:900px)]:w-full [@media(max-width:900px)]:h-[calc(100dvh-64px)] [@media(max-width:900px)]:z-60 [@media(max-width:900px)]:bg-admin-paper [@media(max-width:900px)]:p-6.25"
          : "[@media(max-width:900px)]:hidden",
      )}
    >
      <Link
        className={cn(
          "flex items-center gap-2 text-[1.5rem] font-semibold tracking-[-1px] [&>svg]:text-admin-accent",
          open && "[@media(max-width:900px)]:hidden",
        )}
        href="/"
      >
        <Coffee size={25} strokeWidth={1.6} />
        Click Menu<span className="-ms-1.75 text-admin-accent">.</span>
      </Link>
      <div
        className={cn(
          "flex items-center gap-2.5 mt-3.25",
          open && "[@media(max-width:900px)]:mt-0",
        )}
      >
        <span
          className="bg-admin-accent text-admin-on-accent size-9 rounded-[8px] grid place-items-center font-serif text-[1rem] font-semibold tracking-[0.02em] shrink-0"
          aria-hidden="true"
        >
          {initials(catalog.settings.name)}
        </span>
        <div>
          <strong className="block text-[0.8125rem]">
            {catalog.settings.name}
          </strong>
          <span className="block text-[0.8125rem] text-admin-muted mt-0.5">
            {user ? t.yourRestaurant : t.demoRestaurant}
          </span>
        </div>
      </div>
      <nav aria-label={t.ownerNavigation} className="grid gap-1">
        {routes.filter(route => operationalReads || route.key !== "history").map(({ href, key, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "bg-transparent border-0 rounded-[6px] h-10.5 p-[0_11px] flex items-center gap-2.75 text-start text-admin-muted [&>svg:last-child]:ms-auto [&>svg:last-child]:invisible hover:text-admin-ink rtl:[&>svg.lucide-chevron-right]:-scale-x-100",
              pathname === href &&
                "text-admin-ink bg-admin-active [&>svg:last-child]:visible",
            )}
            aria-current={pathname === href ? "page" : undefined}
            onClick={onNavigate}
          >
            <Icon size={18} />
            {key === "history" ? t.history.title : key === "sections"
              ? t.navSections
              : key === "menu"
                ? t.navMenu
                : key === "orders"
                  ? t.navOrders
                  : key === "restaurant"
                    ? t.settings.title
                    : key === "tables"
                      ? operationalReads ? t.service.title : t.navTables
                      : t.navRestaurant}
            <ChevronRight size={15} />
          </Link>
        ))}
      </nav>
      <div className="mt-auto">
        <a
          className="flex items-center justify-between text-[0.8125rem] mb-6.5"
          href="/menu"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.viewCustomerMenu} <ArrowUpRight size={17} />
        </a>
        <AdminAccount />
      </div>
    </aside>
  );
}
