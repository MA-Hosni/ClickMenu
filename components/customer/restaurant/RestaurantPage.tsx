"use client";

import { useMemberReads } from "../club/MemberReads";
import { Button } from "@/components/ui/button";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "cn";
import type { Catalog, Language, MenuItem } from "../../../lib/types";
import { useStorefront } from "../../../features/storefront/useStorefront";
import { useDineInCheckout } from "../../../features/storefront/useDineInCheckout";
import { loadTrackingCapability } from "../../../features/storefront/order-tracking";
import { getDineInStorage, reconcileDineInCart } from "../../../features/storefront/dine-in-order";
import { formatTndPrice } from "../../../lib/money";
import { VisitNavigation } from "../ordering/SessionBill";
import type { VisitDestination } from "../../../features/storefront/dine-in-order";
import dynamic from "next/dynamic";
import MenuSection from "../menu/MenuSection";
import RestaurantFooter from "./RestaurantFooter";
import RestaurantHeader from "./RestaurantHeader";
import RestaurantHero from "./RestaurantHero";
import { useLocale } from "../../../lib/use-locale";
import { copy } from "../../../features/storefront/i18n/copy";
import RestaurantInfo from "./RestaurantInfo";

// Registered routes mount the drawer immediately. The anonymous public
// menu has no table and cannot open it.
const DineInCheckout = dynamic(() => import("../ordering/DineInCheckout"));

export default function RestaurantPage({
  menuOnly = false,
  tableLabel = "",
  dineInTableToken,
  initialCatalog,
}: {
  menuOnly?: boolean;
  tableLabel?: string;
  dineInTableToken?: string;
  initialCatalog?: Catalog;
}) {
  const dineInMode = Boolean(dineInTableToken);
  const storefront = useStorefront(initialCatalog, dineInTableToken);
  const [destination, navigate] = useState<VisitDestination | null>(null);
  const restaurantName = storefront.catalog.settings.name || "ClickMenu";
  const { subscribeAccount } = useMemberReads();
  const dineInCheckout = useDineInCheckout({
    subscribeAccount,
    tableToken: dineInTableToken ?? "",
    menuItems: storefront.catalog.items,
    cart: storefront.cart,
    cartUnsaved: Boolean(storefront.cartProblem),
    setCart: storefront.replaceCart,
    storefrontReady: !storefront.loading && !storefront.error,
  });
  const cartQuantity = storefront.cart.reduce((sum, item) => sum + item.quantity, 0);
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
  const orderingAvailable = !viewer && dineInMode && !dineInCheckout.paid && dineInCheckout.ready && !dineInCheckout.pending && !dineInCheckout.receipt && !dineInCheckout.completedOrderId;
  const { completedOrderId, startNewOrder, receipt, paid, ownership } = dineInCheckout;
  // Keep the receipt while the drawer is open. Once back at the menu,
  // restore only the unsubmitted remainder under the same cross-tab lock.
  useEffect(() => {
    if (destination || !completedOrderId || paid || !["owner", "available", "unowned"].includes(ownership)) return;
    if (receipt && !loadTrackingCapability(getDineInStorage(), receipt.orderId) && !dineInCheckout.receiptAcknowledged) return;
    void startNewOrder(true);
  }, [completedOrderId, destination, paid, ownership, receipt, dineInCheckout.receiptAcknowledged, startNewOrder]);
  const orderTable = tableLabel;
  const showFloating = !viewer && !shared && !destination &&
    dineInMode && (storefront.cart.length > 0 || dineInCheckout.paid ||
      dineInCheckout.receipt !== null || dineInCheckout.orderHistory.length > 0);
  const controls = useRef<HTMLDivElement>(null);

  // Fixed controls contribute no flow height. Share their measured size with the
  // footer spacer and toast without storing viewport geometry in React state.
  useLayoutEffect(() => {
    const host = controls.current;
    const bar = floatingAction.current ?? host?.querySelector("nav");
    if (!host || !bar) return;
    const measure = () => host.style.setProperty("--bar-height", `${bar.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar, { box: "border-box" });
    return () => {
      observer.disconnect();
      host.style.removeProperty("--bar-height");
    };
  }, [shared, showFloating]);

  function addToCart(item: MenuItem, options: string[], quantity: number) {
    if (!dineInMode || !orderingAvailable) return;
    storefront.addItem(item, options, quantity);
  }

  function changeLanguage(language: Language) {
    storefront.changeLanguage(language);
  }

  return (
    <>
      {dineInMode && <title>{`${storefront.t.menu} · ${restaurantName}`}</title>}
      <RestaurantHeader
        table={dineInMode}
        restaurantName={restaurantName}
        language={storefront.language}
        itemCount={cartQuantity}
        showCart={!viewer && !shared && dineInMode}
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
          awards={dineInCheckout.wallet.awards}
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
              !dineInCheckout.orderingEnabled ? storefront.t.orderingUnavailable : dineInCheckout.claim ? storefront.t.visitOwner : ""}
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
        settings={storefront.catalog.settings}
        restaurantName={restaurantName}
        language={storefront.language}
      />
      <div
        ref={controls}
        className={cn(
          "bg-footer [--edge:calc(1rem+env(safe-area-inset-bottom))] print:hidden",
          !shared && "[@media(min-width:761px)]:[--edge:calc(1.5rem+env(safe-area-inset-bottom))]",
          (shared || showFloating) && "[--notice-bottom:calc(var(--bar-height,0px)+var(--edge)+0.75rem)] h-[calc(var(--bar-height,0px)+var(--edge))]",
        )}
      >
        {/* Keep the modal's background exclusion in place across access recovery. */}
        <div inert={!!destination}>
          {shared && <VisitNavigation checkout={dineInCheckout} language={storefront.language}
            quantity={cartQuantity} navigate={show} />}
        </div>
        {showFloating && (
          <Button variant="unstyled"
            ref={floatingAction}
            className="fixed bottom-[var(--edge)] left-1/2 -translate-x-1/2 z-10 @container flex flex-wrap items-center gap-x-4 gap-y-1 bg-primary text-primary-foreground py-[min(0.75rem,16px)] px-[min(0.75rem,16px)] border border-primary-edge rounded-[2rem] w-[min(90%,22.5rem)] [@media(max-width:760px)]:w-[min(90%,26.25rem)] text-[0.875rem] shadow-[0_5px_25px_var(--shadow-color)] motion-safe:active:translate-y-px [@media(max-width:760px)]:gap-x-[min(0.75rem,12px)] [@media(max-width:760px)]:text-[0.8125rem] print:hidden"
            onClick={() => show("cart")}
          >
            {!dineInCheckout.paid && storefront.cart.length > 0 && <span className="flex items-center justify-center min-h-[min(1.9375rem,48px)] min-w-[min(1.9375rem,48px)] shrink-0 px-1 rounded-full bg-primary-veil">{cartQuantity}</span>}
            <span className="min-w-0 flex-1 text-balance [overflow-wrap:anywhere]">{dineInCheckout.paid ? (dineInCheckout.recoverable ? storefront.t.discountedTitle : storefront.t.paidThanks) : dineInCheckout.receipt ? storefront.t.dineReceiptTitle : storefront.cart.length > 0 ? storefront.t.viewOrder : storefront.t.yourTableOrders}</span>
            {!dineInCheckout.paid && !dineInCheckout.receipt && !dineInCheckout.pending && storefront.cart.length > 0 && orderTotals.subtotalMillimes !== null && (
              <span className="money max-w-full @max-[16rem]:order-last @max-[16rem]:basis-full whitespace-normal! [overflow-wrap:anywhere]">{formatTndPrice(orderTotals.subtotalMillimes, storefront.language)}</span>
            )}
            <ArrowRight className="shrink-0 rtl:rotate-180" size={19} />
          </Button>
        )}
        <div
          className={cn(
            "fixed bottom-[var(--notice-bottom,6.25rem)] left-1/2 -translate-x-1/2 translate-y-2.5 z-15 bg-inverse text-on-inverse rounded-[30px] px-5 py-3 flex items-center gap-2.5 text-[1rem] opacity-0 pointer-events-none whitespace-nowrap [transition:opacity_var(--dur-standard)_var(--ease-out),transform_var(--dur-standard)_var(--ease-out)] [@media(max-width:760px)]:max-w-[92%] [@media(max-width:760px)]:whitespace-normal [@media(max-width:760px)]:w-max print:hidden",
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
      </div>
      {dineInMode && <DineInCheckout
        language={storefront.language}
        catalog={storefront.catalog}
        cart={storefront.cart}
        cartProblem={storefront.cartProblem}
        onRecoverCart={storefront.recoverCart}
        checkout={dineInCheckout}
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
