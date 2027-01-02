"use client";
import { PendingValue } from "./PendingValue";

import { AdminReadBoundary } from "./AdminReads";
import { Button } from "@/components/ui/button";

import type { ReactNode } from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCw, Save } from "lucide-react";
import { useAdmin } from "../../../features/admin/AdminProvider";

type AdminSection = "menu" | "categories" | "orders" | "restaurant" | "tables" | "history" | "club";

export default function AdminPageContent({
  section,
  children,
}: {
  section: AdminSection;
  children: ReactNode;
}) {
  const {
    user,
    catalog,
    loading,
    catalogUnavailable,
    saving,
    saveUncertain,
    dirty,
    t,
    saveCatalog,
  } = useAdmin();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace("/admin/login");
  }, [loading, router, user]);
  const menu = section === "menu" || section === "categories";
  const ownFeedback = section === "restaurant" || section === "history" || section === "club";
  const titles = {
    menu: [t.titleMenu, t.introMenu],
    categories: [t.titleSections, t.introSections],
    history: [t.history.title, ""],
    orders: [t.titleOrders, t.introOrders],
    restaurant: [t.settings.title, t.introRestaurant],
    club: [t.club.title, ""],
    tables: [t.service.title, ""],
  } as const;
  const [title, intro] = titles[menu ? "menu" : section];

  return (
    <main id="admin-content" tabIndex={-1} className="bg-admin-surface border border-admin-line rounded-[16px] me-2 mb-2 p-8 min-h-[calc(100vh-72px)] [@media(max-width:1150px)]:p-6 max-lg:ms-2 [@media(max-width:900px)]:p-6.5 [@media(max-width:640px)]:m-0! [@media(max-width:640px)]:p-[24px_18px]! [@media(max-width:640px)]:border-0 [@media(max-width:640px)]:rounded-none [@media(max-width:640px)]:min-h-[calc(100vh-64px)]">
      <title>{`${title} · ClickMenu`}</title>
      {section !== "orders" && !ownFeedback && <div className={menu ? "flex flex-wrap items-center justify-between gap-1 -mt-4 sm:-mt-2" : section === "tables" ? "sr-only" : "flex flex-wrap items-center justify-between gap-3 mb-5"}>
        <div>
          <h1 className={menu ? "font-sans text-xl font-semibold tracking-tight sm:text-2xl" : "text-[1.625rem] font-medium leading-[1.2] tracking-[-0.6px] mb-2 font-sans [@media(max-width:640px)]:text-[1.5rem]"}>
            {title}
          </h1>
          {!menu && <p className="text-admin-muted text-[0.8125rem] [@media(max-width:640px)]:hidden">
            {intro}
          </p>}
        </div>
        {user && section !== "tables" && !(saveUncertain && !dirty) && (
          <Button variant="unstyled"
            type="button"
            className="border border-transparent rounded-[6px] min-h-9.5 inline-flex items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] bg-admin-ink text-admin-on-ink hover:bg-admin-ink-hover disabled:bg-admin-disabled-bg! disabled:text-admin-disabled-ink! [@media(max-width:640px)]:min-h-11 [@media(max-width:640px)]:p-[8px_10px] [@media(max-width:640px)]:whitespace-normal [@media(max-width:640px)]:min-w-25.5"
            aria-description={menu ? t.menuWorkspace.saveScope : undefined}
            onClick={() => void saveCatalog()}
            disabled={loading || (menu && catalogUnavailable) || saving || (!dirty && catalog.revision > 0)}
          >
            <Save size={16} />
            {saving
              ? t.saving
              : dirty
                ? t.saveChanges
                : catalog.revision === 0
                  ? t.saveYourMenu
                  : t.saved}
          </Button>
        )}
      </div>}
      {menu && <span className="sr-only" role="status">{saving ? t.saving : dirty ? t.unsaved : ""}</span>}
      {!ownFeedback && <CatalogFeedback menu={menu} />}
      {!ownFeedback && dirty && !menu && (
        <p className="text-admin-muted text-[0.8125rem] m-[-8px_0_22px]">
          {t.unsaved}
        </p>
      )}
      {loading || !user ? (
        <>
          <div role="status" aria-busy={loading}>
            <p className="text-[0.8125rem] text-admin-muted">{t.opening}</p>
            {[1, 2, 3, 4].map((number) => (
              <div
                className="flex gap-4.5 items-center h-22.5 border-b border-admin-line"
                key={number}
              >
                <span className="w-15 h-15 bg-admin-skeleton rounded-[6px]" />
                <PendingValue width="w-45" />
                <PendingValue width="w-15 ms-auto" />
              </div>
            ))}
          </div>
          {/* Keep the route segment rendered while the session check is pending. */}
          <div hidden aria-hidden="true">
            {children}
          </div>
        </>
      ) : (
        <>
          {user && !(menu && catalogUnavailable) && catalog.revision === 0 && !ownFeedback && section !== "orders" && section !== "tables" && (
            <p className="text-[0.8125rem] bg-admin-notice-bg rounded-[6px] p-[14px_16px] leading-[1.6] m-0 mb-6">
              {t.catalogSetup}
            </p>
          )}
          <AdminReadBoundary>{!(menu && catalogUnavailable) && children}</AdminReadBoundary>
        </>
      )}
    </main>
  );
}

export function CatalogFeedback({ menu = false, restaurant = false }: { menu?: boolean; restaurant?: boolean }) {
  const { saveUncertain, user, loading, catalogUnavailable, conflict, t, saving, saveCatalog, error, dirty, reload, notice } = useAdmin();
  const recovering = saveUncertain && (menu || restaurant) && user && !loading && !catalogUnavailable;
  return (
    <>
      {recovering && (
        <div role="alert" className="my-3 flex flex-wrap items-center justify-between gap-x-3 border-s-4 border-admin-attention-ink bg-admin-attention-bg px-3 py-2 text-sm text-admin-attention-ink">
          <p>{saveUncertain === "checkFailed" && !conflict ? t.menuWorkspace.checkFailed : restaurant ? t.settings.uncertainCatalog : t.menuWorkspace.uncertain}</p>
          <Button variant="unstyled" type="button" className="min-h-11 font-semibold underline" disabled={saving}
            onClick={() => void saveCatalog({ checkOnly: true })}>
            {t.menuWorkspace.check}
          </Button>
        </div>
      )}
      {error && (!recovering || conflict) && (
        <div
          className="flex items-start justify-between flex-wrap gap-2.5 bg-admin-error-bg p-[12px_16px] rounded-[6px] mb-4.5 text-[0.8125rem]"
          role="alert"
        >
          <p className="text-admin-error">{error}{(menu || restaurant) && conflict && <> {t.menuWorkspace.conflict}</>}</p>
          {conflict ? (
            <Button variant="unstyled"
              type="button"
              className="bg-none border-0 underline flex items-center gap-1.25 p-0 [@media(max-width:640px)]:min-h-10"
              onClick={() => {
                if (window.confirm(t.confirmReloadSaved)) void reload();
              }}
            >
              {t.reloadSaved}
            </Button>
          ) : (
            <Button variant="unstyled"
              type="button"
              className="bg-none border-0 underline flex items-center gap-1.25 p-0 [@media(max-width:640px)]:min-h-10"
              onClick={() => {
                if (!dirty || window.confirm(t.confirmReload)) void reload();
              }}
            >
              <RefreshCw size={14} />
              {t.retryLoading}
            </Button>
          )}
        </div>
      )}
      {notice && (
        <div
          className="flex items-center gap-2.5 bg-admin-success-bg p-[12px_16px] rounded-[6px] mb-4.5 text-[0.8125rem]"
          role="status"
        >
          <Check size={16} />
          <p>{notice}</p>
        </div>
      )}
    </>
  );
}
