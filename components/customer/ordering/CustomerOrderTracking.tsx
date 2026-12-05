"use client";

import { Button } from "@/components/ui/button";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { cn } from "cn";
import {
  fetchCustomerOrderTrackingStatus,
  createCustomerTrackingRequestGate,
  forgetTrackingCapability,
  isTerminalCustomerOrderStatus,
  resolveTrackingCapability,
  saveTrackingCapability,
  shouldPollCustomerOrderStatus,
  trackingLink,
  trackingTokenFromHash,
  type CustomerOrderStatus,
  type CustomerOrderTrackingStatus,
} from "../../../features/storefront/order-tracking";
import type { Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";

const LANGUAGE_KEY = "tabletap:language";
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

export default function CustomerOrderTracking({ orderId }: { orderId: string }) {
  const [language, setLanguage] = useState<Language>("en");
  const [token, setToken] = useState<string | null>(null);
  const [tokenResolved, setTokenResolved] = useState(false);
  const [status, setStatus] = useState<CustomerOrderTrackingStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [linkActionMessage, setLinkActionMessage] = useState("");
  const [requestGate] = useState(createCustomerTrackingRequestGate);
  const requestIdentity = JSON.stringify([orderId, token]);
  const t = copy[language];

  useEffect(() => {
    let savedLanguage: Language | null = null;
    try {
      const saved = localStorage.getItem(LANGUAGE_KEY);
      if (saved === "en" || saved === "fr" || saved === "ar") savedLanguage = saved;
    } catch {
      // English remains the safe default when browser storage is unavailable.
    }
    const timer = window.setTimeout(() => {
      if (savedLanguage) setLanguage(savedLanguage);
      const hash = window.location.hash;
      let capability = hash && hash !== "#" ? trackingTokenFromHash(hash) : null;
      if (!hash || hash === "#") {
        try {
          capability = resolveTrackingCapability(hash, window.localStorage, orderId);
        } catch {
          // The recovery copy is optional; storage can be disabled or cleared.
        }
      }
      setToken(capability);
      setTokenResolved(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [orderId]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  useLayoutEffect(() => {
    requestGate.activate(requestIdentity);
    return () => requestGate.deactivate();
  }, [requestGate, requestIdentity]);

  const refresh = useCallback(async () => {
    if (!token) {
      setUnavailable(true);
      setRefreshing(false);
      return;
    }
    const ticket = requestGate.begin(requestIdentity);
    if (!ticket) return;
    setRefreshing(true);
    try {
      const result = await fetchCustomerOrderTrackingStatus(orderId, token);
      if (!requestGate.canCommit(ticket)) return;
      if (!result) {
        setUnavailable(true);
        return;
      }
      setUnavailable(false);
      setStatus(result);
      try {
        saveTrackingCapability(window.localStorage, orderId, token);
      } catch {
        // The URL fragment remains a usable capability if local storage is unavailable.
      }
    } finally {
      if (requestGate.finish(ticket)) setRefreshing(false);
    }
  }, [orderId, requestGate, requestIdentity, token]);

  useEffect(() => {
    if (!tokenResolved) return;
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh, tokenResolved]);

  useEffect(() => {
    if (!shouldPollCustomerOrderStatus(status)) return;
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(interval);
  }, [refresh, status]);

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
    ? new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(updatedAt)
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
    setToken(null);
    setStatus(null);
    setUnavailable(true);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setLinkActionMessage(t.trackingForgotten);
  }

  return (
    <main className="mx-auto min-h-screen w-[min(760px,90%)] pt-6 pb-18">
      <header className="flex items-center justify-between border-b border-border pb-5">
        <Link
          className="inline-flex min-h-11 items-center gap-2.25 whitespace-nowrap font-serif text-[1.875rem] font-semibold tracking-[-0.04em] [@media(max-width:1100px)]:text-[1.625rem] [@media(max-width:760px)]:gap-0.5 [@media(max-width:760px)]:text-[1.375rem] [@media(min-width:0px)_and_(max-width:350px)]:text-[1.25rem] arabic:tracking-[normal] arabic:leading-[1.35]"
          href="/"
        >
          The Hood
        </Link>
        <Link className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" href="/menu">{t.menu}</Link>
      </header>
      <section className="mx-auto mt-[clamp(48px,10vh,100px)] w-[min(560px,100%)] rounded-[16px] border border-border bg-card p-[clamp(24px,6vw,48px)] shadow-[0_18px_52px_var(--shadow-color)]" aria-live="polite">
        <p className="eyebrow">{t.trackingEyebrow}</p>
        <h1 className="mt-2 mb-6.5 text-[clamp(2rem,7vw,3.25rem)] leading-[1.05]">{t.trackingTitle}</h1>
        {status ? (
          <>
            <p className="flex justify-between gap-5 border-b border-border py-3.5">
              {t.trackingReference}: <strong className="tracking-[0.08em]">#{status.orderReference}</strong>
            </p>
            <p className="flex justify-between gap-5 border-b border-border py-3.5">
              <span>{t.trackingCurrentStatus}</span>
              <strong className="text-end">{statusLabel}</strong>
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
        ) : unavailable ? (
          <p role="alert" className="text-destructive">
            {token ? t.trackingUnavailable : t.trackingLinkMissing}
          </p>
        ) : (
          <p role="status">{t.trackingLoading}</p>
        )}
        {linkActionMessage && <p role="status">{linkActionMessage}</p>}
        <Button variant="unstyled"
          className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5"
          type="button"
          disabled={!tokenResolved || refreshing}
          onClick={() => void refresh()}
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
