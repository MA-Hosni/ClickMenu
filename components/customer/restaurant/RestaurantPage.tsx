"use client";

import { Button } from "@/components/ui/button";

import { useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "cn";
import type { Catalog, Language, MenuItem } from "../../../lib/types";
import { useStorefront } from "../../../features/storefront/useStorefront";
import { useDineInCheckout } from "../../../features/storefront/useDineInCheckout";
import { reconcileDineInCart } from "../../../features/storefront/dine-in-order";
import { formatTndPrice } from "../../../lib/money";
import { VisitNavigation } from "../ordering/SessionBill";
import type { VisitDestination } from "../../../features/storefront/dine-in-order";
import DineInCheckout from "../ordering/DineInCheckout";
import MenuSection from "../menu/MenuSection";
import RestaurantFooter from "./RestaurantFooter";
import RestaurantHeader from "./RestaurantHeader";
import RestaurantHero from "./RestaurantHero";
import { useLocale } from "../../../lib/use-locale";
import { copy } from "../../../features/storefront/i18n/copy";
import RestaurantInfo from "./RestaurantInfo";

export default function RestaurantPage({
  menuOnly = false,
  tableLabel = "",
  dineInTableToken,
  initialCatalog,
  intakeEnabled = true,
  sessionCheckout = false,
}: {
  menuOnly?: boolean;
  tableLabel?: string;
  dineInTableToken?: string;
  initialCatalog?: Catalog;
  intakeEnabled?: boolean;
  sessionCheckout?: boolean;
}) {
  const dineInMode = Boolean(dineInTableToken);
  const storefront = useStorefront(tableLabel, initialCatalog, dineInTableToken, sessionCheckout);
  const [destination, navigate] = useState<VisitDestination | null>(null);
  const restaurantName = storefront.catalog.settings.name || "The Hood";
  const dineInCheckout = useDineInCheckout({
    sessionCheckout,
    tableToken: dineInTableToken ?? "",
    menuItems: storefront.catalog.items,
    cart: storefront.cart,
    cartUnsaved: Boolean(storefront.cartProblem),
    setCart: storefront.replaceCart,
    storefrontReady: !storefront.loading && !storefront.error,
  });
  const orderTotals = reconcileDineInCart(storefront.cart, storefront.catalog.items);
  const floatingAction = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const menu = useRef<HTMLElement>(null);
  function show(view: VisitDestination) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    navigate(view);
  }
  const viewer = dineInCheckout.ownership === "other";
  const shared = !!dineInCheckout.session;
  const orderingAvailable = !viewer && dineInMode && !dineInCheckout.paid && dineInCheckout.ready && !dineInCheckout.pending && !dineInCheckout.receipt;
  const orderTable = tableLabel;

  function addToCart(item: MenuItem, options: string[], quantity: number) {
    if (!dineInMode || viewer || dineInCheckout.paid || dineInCheckout.pending || dineInCheckout.receipt) return;
    storefront.addItem(item, options, quantity);
  }

  function changeLanguage(language: Language) {
    storefront.changeLanguage(language);
  }

  return (
    <>
      {dineInMode && <title>{`${storefront.t.menu} · ${restaurantName}`}</title>}
      <RestaurantHeader
        restaurantName={restaurantName}
        language={storefront.language}
        itemCount={storefront.cart.reduce((sum, item) => sum + item.quantity, 0)}
        showCart={!viewer && !shared && dineInMode && (sessionCheckout || storefront.cart.length > 0 || dineInCheckout.receipt !== null || dineInCheckout.orderHistory.length > 0)}
        onLanguageChange={changeLanguage}
        onOpenCart={() => show("cart")}
      />
      {!menuOnly && (
        <RestaurantHero
          language={storefront.language}
          tagline={storefront.catalog.settings.tagline}
          restaurantName={restaurantName}
        />
      )}
      <main ref={menu} tabIndex={-1} className={shared ? "[&_button]:scroll-mb-28" : undefined}>
        <MenuSection
          catalog={storefront.catalog}
          language={storefront.language}
          menuOnly={menuOnly}
          loading={storefront.catalogLoading}
          error={storefront.error}
          orderTable={orderTable}
          notice={viewer ? storefront.t.visitViewer + (!dineInCheckout.receipt && storefront.cart.length ? " " + storefront.t.visitRetained : "")
            : dineInCheckout.ownership === "unowned" ? storefront.t.visitReset
            : dineInCheckout.ownership === "changed" ? storefront.t.dineOwnershipChanged
            : dineInCheckout.ownership === "unavailable" ? storefront.t.visitUnavailable
            : dineInCheckout.ownership !== "loading" && !dineInCheckout.paid &&
              !(dineInCheckout.orderingEnabled ?? intakeEnabled) ? storefront.t.orderingUnavailable : dineInCheckout.claim ? storefront.t.visitOwner : ""}
          orderingEnabled={orderingAvailable}
          dineInMode={dineInMode}
          onRetry={storefront.retry}
          onAddToCart={addToCart}
        />
        <RestaurantInfo
          catalog={storefront.catalog}
          language={storefront.language}
        />
      </main>
      <RestaurantFooter
        restaurantName={restaurantName}
        language={storefront.language}
      />
      {/* Keep the modal's background exclusion in place across access recovery. */}
      <div inert={!!destination}>
        {shared && <VisitNavigation checkout={dineInCheckout} language={storefront.language}
          quantity={storefront.cart.reduce((sum, item) => sum + item.quantity, 0)} navigate={show} />}
      </div>
      {!viewer && !shared && dineInMode && (storefront.cart.length > 0 || dineInCheckout.paid || dineInCheckout.receipt !== null || dineInCheckout.orderHistory.length > 0) && !destination && (
        <Button variant="unstyled"
          ref={floatingAction}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-10 flex items-center gap-4.25 bg-primary text-primary-foreground py-3 pe-5 ps-3 border border-primary-edge rounded-[50px] min-w-90 text-[0.875rem] shadow-[0_5px_25px_var(--shadow-color)] motion-safe:active:translate-y-px [@media(max-width:760px)]:min-w-0 [@media(max-width:760px)]:w-[90%] [@media(max-width:760px)]:max-w-105 [@media(max-width:760px)]:bottom-[calc(1rem+env(safe-area-inset-bottom))] [@media(max-width:760px)]:gap-3 [@media(max-width:760px)]:text-[0.8125rem] print:hidden"
          onClick={() => show("cart")}
        >
          {!dineInCheckout.paid && storefront.cart.length > 0 && <span className="flex items-center justify-center size-7.75 rounded-full bg-primary-veil">{storefront.cart.reduce((sum, item) => sum + item.quantity, 0)}</span>}
          <span className="min-w-0 flex-1">{dineInCheckout.paid ? storefront.t.paidThanks : dineInCheckout.receipt ? storefront.t.dineReceiptTitle : storefront.cart.length > 0 ? storefront.t.viewOrder : storefront.t.yourTableOrders}</span>
          {!dineInCheckout.paid && !dineInCheckout.receipt && !dineInCheckout.pending && storefront.cart.length > 0 && orderTotals.subtotalMillimes !== null && (
            <span className="shrink-0 money">{formatTndPrice(orderTotals.subtotalMillimes, storefront.language)}</span>
          )}
          <ArrowRight className="shrink-0 rtl:rotate-180" size={19} />
        </Button>
      )}
      <div
        className={cn(
          "fixed bottom-25 left-1/2 -translate-x-1/2 translate-y-2.5 z-15 bg-inverse text-on-inverse rounded-[30px] px-5 py-3 flex items-center gap-2.5 text-[1rem] opacity-0 pointer-events-none whitespace-nowrap [transition:opacity_var(--dur-standard)_var(--ease-out),transform_var(--dur-standard)_var(--ease-out)] [@media(max-width:760px)]:max-w-[92%] [@media(max-width:760px)]:whitespace-normal [@media(max-width:760px)]:w-max print:hidden",
          storefront.notice ? "opacity-100 translate-y-0" : "",
        )}
        role="status"
        aria-live="polite"
      >
        {storefront.notice && (
          <>
            {!storefront.cartProblem && <Check size={17} />}
            {storefront.notice}
          </>
        )}
      </div>
      {dineInMode && <DineInCheckout
        language={storefront.language}
        catalog={storefront.catalog}
        cart={storefront.cart}
        cartProblem={storefront.cartProblem}
        onRecoverCart={storefront.recoverCart}
        checkout={dineInCheckout}
        intakeEnabled={intakeEnabled}
        onRefreshCatalog={storefront.retry}
        finalFocus={() => trigger.current?.isConnected && trigger.current !== document.body
          ? trigger.current : floatingAction.current ?? menu.current?.querySelector<HTMLButtonElement>("#menu button:not(:disabled)") ?? null}
        open={!!destination}
        destination={destination ?? "cart"}
        navigate={navigate}
        onClose={() => navigate(null)}
        tableLabel={orderTable}
        onQuantityChange={storefront.changeQuantity}
      />}
    </>
  );
}

export function TableMenuStatus({ loading = false }: { loading?: boolean }) {
  const [language] = useLocale("storefront");
  const t = copy[language];
  if (loading) return <p role="status" className="table-menu-loading">{t.menuLoading}</p>;
  return (
    <main className="grid min-h-[60vh] place-content-center gap-4 px-6 py-12 text-center">
      <title>{`${t.qrUnavailable} · ClickMenu`}</title>
      <h1 className="text-3xl leading-tight">{t.qrUnavailable}</h1>
      <p className="text-muted-foreground">{t.qrHelp}</p>
    </main>
  );
}
