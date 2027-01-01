"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "cn";
import {
  forgetTrackingCapability,
  loadTrackingCapability,
  isTerminalCustomerOrderStatus,
  resolveTrackingCapability,
  saveTrackingCapability,
  trackingLink,
  trackingTokenFromHash,
  type CustomerOrderStatus,
} from "../../../features/storefront/order-tracking";
import { watchTracking, type TrackingView } from "../../../features/storefront/watch-tracking";
import { trackingBrand } from "../../../features/storefront/tracking-brand";
import { markCustomerEntry } from "@/lib/club-traversal";
import { useLocale } from "@/lib/use-locale";
import type { Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";


const STATUS_LABEL: Record<Language, Record<CustomerOrderStatus, keyof typeof copy.en>> = {
  en: {
    pending: "trackingStatusPending",
    confirmed: "trackingStatusConfirmed",
    preparing: "trackingStatusPreparing",
    completed: "trackingStatusCompleted",
    rejected: "trackingStatusRejected",
    cancelled: "trackingStatusCancelled",
  },
  fr: {
    pending: "trackingStatusPending",
    confirmed: "trackingStatusConfirmed",
    preparing: "trackingStatusPreparing",
    completed: "trackingStatusCompleted",
    rejected: "trackingStatusRejected",
    cancelled: "trackingStatusCancelled",
  },
  ar: {
    pending: "trackingStatusPending",
    confirmed: "trackingStatusConfirmed",
    preparing: "trackingStatusPreparing",
    completed: "trackingStatusCompleted",
    rejected: "trackingStatusRejected",
    cancelled: "trackingStatusCancelled",
  },
};

type TrackingProps = { orderId: string; restaurantName: string };

export default function CustomerOrderTracking({ orderId }: { orderId: string }) {
  const [restaurantName, setRestaurantName] = useState("ClickMenu");
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3000);
    void trackingBrand(controller.signal).then(name => {
      window.clearTimeout(timeout);
      if (!controller.signal.aborted) setRestaurantName(name);
    });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);
  useEffect(() => {
    const previous = document.title;
    const title = `Order tracking · ${restaurantName}`;
    document.title = title;
    return () => {
      if (document.title === title) document.title = previous;
    };
  }, [restaurantName]);

  return <TrackingIdentity key={orderId} orderId={orderId} restaurantName={restaurantName} />;
}

function TrackingIdentity({ orderId, restaurantName }: TrackingProps) {
  useLayoutEffect(markCustomerEntry, []);
  const [forgotten, setForgotten] = useState(false);
  const [token, setToken] = useState<string | null>();
  useEffect(() => {
    function resolve() {
      setForgotten(false);
      const hash = window.location.hash;
      try {
        setToken(resolveTrackingCapability(hash, window.localStorage, orderId));
      } catch {
        setToken(trackingTokenFromHash(hash));
      }
    }
    const timer = window.setTimeout(resolve, 0);
    window.addEventListener("hashchange", resolve);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", resolve);
    };
  }, [orderId]);
  return <TrackingCard key={token ?? "empty"} orderId={orderId} restaurantName={restaurantName} token={token} forgotten={forgotten} forget={() => { setForgotten(true); setToken(null); }} />;
}

function TrackingCard({ orderId, restaurantName, token, forget, forgotten }: {
  restaurantName: string;
  orderId: string; token: string | null | undefined; forget: () => void; forgotten: boolean;
}) {
  const [language] = useLocale("storefront");
  const t = copy[language];
  const [view, setView] = useState<TrackingView>({});
  const { status, refreshing, warning, lastSync } = view;
  const [linkActionMessage, setLinkActionMessage] = useState("");
  const controller = useRef<ReturnType<typeof watchTracking> | null>(null);
  useEffect(() => {
    if (!token) return;
    const watcher = watchTracking(orderId, token, setView);
    controller.current = watcher;
    return () => {
      controller.current = null;
      watcher.stop();
    };
  }, [orderId, token]);
  useEffect(() => {
    if (!token) return;
    try {
      if (view.unavailable && loadTrackingCapability(window.localStorage, orderId) === token)
        forgetTrackingCapability(window.localStorage, orderId);
      else if (status)
        saveTrackingCapability(window.localStorage, orderId, token);
    } catch {
      // The fragment is still usable without storage.
    }
  }, [orderId, status, token, view.unavailable]);

  const steps = [
    { status: "pending", label: t.trackingStepReceived },
    { status: "confirmed", label: t.trackingStepConfirmed },
    { status: "preparing", label: t.trackingStepPreparing },
    { status: "completed", label: t.trackingStepCompleted },
  ] as const;
  const activeStep = status
    ? steps.findIndex((step) => step.status === status.status)
    : -1;
  const statusLabel = status ? t[STATUS_LABEL[language][status.status]] : "";
  const updatedAt = status ? new Date(status.updatedAt) : null;
  const formattedUpdatedAt = updatedAt && Number.isFinite(updatedAt.getTime())
    ? new Intl.DateTimeFormat(language, { timeZone: "Africa/Tunis", dateStyle: "medium", timeStyle: "short" }).format(updatedAt)
    : null;

  async function saveOrShareTrackingLink(share: boolean) {
    if (!token) return;
    const url = trackingLink(window.location.origin, `/track/${encodeURIComponent(orderId)}`, token);
    try {
      if (share && navigator.share) await navigator.share({ title: t.trackingTitle, url });
      else await navigator.clipboard.writeText(url);
      setLinkActionMessage(t.trackingLinkCopied);
    } catch {
      setLinkActionMessage(t.trackingCopyUnavailable);
    }
  }

  function forgetOrder() {
    try {
      forgetTrackingCapability(window.localStorage, orderId);
    } catch {
      // The storage implementation already reports unavailable storage safely.
    }
    forget();
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }

  return (
    <main className="mx-auto min-h-screen [overflow-wrap:anywhere] @container w-[min(760px,90%)] pt-6 pb-18">
      <header className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border pb-5">
        <Link
          className="inline-flex min-h-11 items-center gap-2.25 max-w-full font-serif text-[1.875rem] font-semibold tracking-[-0.04em] [@media(max-width:1100px)]:text-[1.625rem] [@media(max-width:760px)]:gap-0.5 [@media(max-width:760px)]:text-[1.375rem] [@media(min-width:0px)_and_(max-width:350px)]:text-[1.25rem] arabic:tracking-[normal] arabic:leading-[1.35]"
          href="/"
        >
          <bdi>{restaurantName}</bdi>
        </Link>
        <Link className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" href="/menu">{t.menu}</Link>
      </header>
      <section className="mx-auto mt-[clamp(48px,10vh,100px)] @max-[14rem]:mt-4 @max-[14rem]:px-3 w-[min(560px,100%)] rounded-[16px] border border-border bg-card p-[clamp(24px,6vw,48px)] shadow-[0_18px_52px_var(--shadow-color)]">
        <p className="eyebrow">{t.trackingEyebrow}</p>
        <h1 className="mt-2 mb-6.5 hyphens-auto text-[clamp(2rem,7vw,3.25rem)] @max-[11rem]:text-[1.625rem] leading-[1.05]">{t.trackingTitle}</h1>
        <div role="status">
          {warning && (
            <p data-tracking-warning className="mb-3 border-s-2 border-primary ps-3 text-sm leading-relaxed">
              {warning === "manual" ? t.trackingManual : warning === "manualWaiting" ? t.trackingManualWaiting :
                warning === "offline" ? t.trackingOffline : warning === "waiting" ? t.trackingWaiting :
                warning === "delayed" ? t.trackingDelayed : t.trackingTemporary}
              {lastSync && <> {t.trackingLastSync} <bdi>{new Intl.DateTimeFormat(language, { timeZone: "Africa/Tunis", timeStyle: "medium" }).format(lastSync)}</bdi></>}
            </p>
          )}
        </div>
        {status ? (
          <>
            <p className="flex flex-wrap justify-between gap-x-5 gap-y-1 border-b border-border py-3.5">
              {t.trackingReference}: <strong dir="ltr" className="ms-auto tracking-[0.08em]">#{status.orderReference}</strong>
            </p>
            <p className="flex flex-wrap justify-between gap-x-5 gap-y-1 border-b border-border py-3.5">
              <span>{warning ? t.trackingPrevious : t.trackingCurrentStatus}</span>
              <strong aria-live="polite" className="ms-auto">{statusLabel}</strong>
            </p>
            {status.status === "rejected" || status.status === "cancelled" ? (
              <p className="my-6 rounded-lg border-s-4 border-s-primary bg-surface-warm p-4">{t[STATUS_LABEL[language][status.status]]}</p>
            ) : (
              <ol className="my-5.5 grid list-none gap-0 p-0" aria-label={t.trackingProgress}>
                {steps.map((step, index) => (
                  <li
                    key={step.status}
                    className={cn(
                      "flex min-h-10.5 items-center gap-3 text-muted-foreground",
                      index < activeStep && "text-foreground",
                      index === activeStep && "text-foreground font-bold",
                    )}
                    aria-current={index === activeStep ? "step" : undefined}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-3 rounded-full border-2 border-input bg-background",
                        (index < activeStep || index === activeStep) && "border-primary bg-primary",
                      )}
                    />
                    {step.label}
                  </li>
                ))}
              </ol>
            )}
            {formattedUpdatedAt && (
              <p className="mt-4.5 mb-5.5 text-[0.875rem] text-muted-foreground">
                {t.trackingLastUpdated}: <time dateTime={updatedAt?.toISOString()}>{formattedUpdatedAt}</time>
              </p>
            )}
            <div className="flex flex-wrap gap-2.5">
              <Button variant="unstyled" className="inline-flex min-h-12.5 flex-[1_1_150px] items-center justify-center gap-6 rounded-[30px] border border-border bg-transparent px-6 py-3.25 text-[0.9375rem] font-medium hover:bg-card [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" type="button" onClick={() => void saveOrShareTrackingLink(false)}>{t.trackingCopyLink}</Button>
              <Button variant="unstyled" className="inline-flex min-h-12.5 flex-[1_1_150px] items-center justify-center gap-6 rounded-[30px] border border-border bg-transparent px-6 py-3.25 text-[0.9375rem] font-medium hover:bg-card [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" type="button" onClick={() => void saveOrShareTrackingLink(true)}>{t.trackingShareLink}</Button>
              <Button variant="unstyled" className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" type="button" onClick={forgetOrder}>{t.trackingForgetOrder}</Button>
            </div>
            <p className="text-[0.86rem] leading-normal text-muted-foreground">{t.trackingRecoveryScope}</p>
          </>
        ) : view.unavailable || token === null ? (
          <p role="alert" className="text-destructive">
            {forgotten ? t.trackingForgotten : token ? t.trackingUnavailable : t.trackingLinkMissing}
          </p>
        ) : (
          !warning && <p role="status">{t.trackingLoading}</p>
        )}
        {linkActionMessage && <p role="status">{linkActionMessage}</p>}
        <Button variant="unstyled"
          className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5"
          type="button"
          disabled={!token || refreshing || view.terminalOffline || warning === "waiting" || warning === "manualWaiting" || warning === "offline"}
          onClick={() => controller.current?.refresh()}
        >
          {refreshing ? t.trackingRefreshing : t.trackingRefresh}
        </Button>
        {status && isTerminalCustomerOrderStatus(status.status) && (
          <p className="mt-4.5 mb-5.5 text-[0.875rem] text-muted-foreground">{t.trackingTerminalNote}</p>
        )}
      </section>
    </main>
  );
}
