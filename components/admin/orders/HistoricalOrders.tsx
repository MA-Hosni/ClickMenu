"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useRef, useState } from "react";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import {
  createHistoricalOrdersArchiveController,
  isHistoricalArchiveFilterEmpty,
} from "../../../features/admin/historical-orders-archive";
import type { HistoricalOrderRecord } from "../../../features/admin/historical-orders-archive";
import { formatDineInTotal } from "../../../features/admin/dine-in-orders-list";
import type { DineInOrderSummary } from "../../../features/admin/dine-in-orders-list";
import { Input } from "../../ui/input";

/** The status colour of a preserved order, matching the live board. */
const STATUS_TEXT: Record<DineInOrderSummary["status"], string> = {
  pending: "text-admin-attention-ink",
  confirmed: "text-admin-accent",
  preparing: "text-admin-on",
  completed: "text-admin-muted",
  rejected: "text-admin-off",
  cancelled: "text-admin-off",
};

export default function HistoricalOrders() {
  return <><NormalizedOrders /><PreservedOrders /></>;
}

export function NormalizedOrders({fetcher,standalone=false}: {fetcher?: typeof fetch;standalone?:boolean}) {
  const { user } = useAdmin();
  const { t, language } = useAdminCopy();
  const [controller] = useState(() => createHistoricalOrdersArchiveController(fetcher));
  const [state, setState] = useState(() => controller.getSnapshot());
  const [query, setQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const firstFilterRun = useRef(true);

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    void controller.start();
    return unsubscribe;
  }, [controller]);

  useEffect(() => {
    if (firstFilterRun.current) {
      firstFilterRun.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void controller.setFilter({ query, fromDate, toDate });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [controller, query, fromDate, toDate]);

  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr-TN" : "en-TN";
  const time = new Intl.DateTimeFormat(locale, { ...(!standalone ? {} : {timeZone:"Africa/Tunis"}), dateStyle: "medium", timeStyle: "short" });
  const filtering = !isHistoricalArchiveFilterEmpty({ query, fromDate, toDate });

  if (!user) return <p className="my-4.5 text-admin-muted text-[0.8125rem] leading-[1.65]">{t.ordersSignIn}</p>;

  return (
    <section aria-label={t.historicalOrdersHeading}>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 mt-1 mb-4.5 pb-4 border-b border-admin-line">
        <label className="min-w-0 max-w-full">
          <span className="sr-only">{t.historicalOrdersSearch}</span>
          <Input
            className="min-h-10 w-75 min-w-0 max-w-full px-3 py-1.5 border border-admin-control rounded-[6px] bg-admin-surface text-admin-ink text-[0.8125rem]"
            type="search"
            value={query}
            placeholder={t.historicalOrdersSearch}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="inline-flex items-center gap-1.75 text-admin-muted text-[0.75rem]">
          <span>{t.historicalOrdersFrom}</span>
          <Input
            className="min-h-10 px-2.5 py-1.5 border border-admin-control rounded-[6px] bg-admin-surface text-admin-ink text-[0.8125rem]"
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>
        <label className="inline-flex items-center gap-1.75 text-admin-muted text-[0.75rem]">
          <span>{t.historicalOrdersTo}</span>
          <Input
            className="min-h-10 px-2.5 py-1.5 border border-admin-control rounded-[6px] bg-admin-surface text-admin-ink text-[0.8125rem]"
            type="date"
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>
        {filtering && (
          <Button variant="unstyled"
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
            onClick={() => { setQuery(""); setFromDate(""); setToDate(""); }}
          >
            {t.historicalOrdersClearFilters}
          </Button>
        )}
        <span className="ms-auto text-admin-muted text-[0.75rem] tabular-nums" role="status">
          {t.historicalOrdersCount(state.orders.length)}
        </span>
      </div>

      {state.loading && (
        <p className="mt-4 mb-0 py-5 px-4 border border-admin-line rounded-[9px] bg-admin-surface text-admin-muted" role="status">
          {t.historicalOrdersLoading}
        </p>
      )}
      {state.error && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-[0.8125rem]" role="alert">
          <p className="m-0 text-admin-error">{t.historicalOrdersError}</p>
          <Button variant="unstyled"
            className="flex items-center gap-1.25 p-0 border-0 bg-transparent underline"
            type="button"
            onClick={() => { void controller.setFilter({ query, fromDate, toDate }); }}
          >
            {t.dineInOrdersRetry}
          </Button>
        </div>
      )}

      {!state.loading && !state.error && !state.orders.length && (
        <p className="py-7.5">{t.historicalOrdersEmpty}</p>
      )}

      {!!state.orders.length && (
        <ol className="mt-1 mb-0 p-0 list-none">
          {state.orders.map((order) => {
            const placed = new Date(Number(order.createdAt));
            const validDate = !Number.isNaN(placed.getTime());
            return (
              <li className="pt-4.5 pr-0 pb-4.5 pl-0 text-[0.8125rem] border-b border-admin-line" key={order.orderId}>
                <div className="flex justify-between gap-4">
                  <strong className="block text-[0.875rem] font-medium">
                    {t.dineInTable(order.tableLabel)}
                    {order.customerName?.trim() ? ` · ${order.customerName.trim()}` : ""}
                  </strong>
                  <div className="text-end tabular-nums">
                    <span
                      className={`block mt-0.75 text-[0.8125rem] font-semibold whitespace-nowrap ${STATUS_TEXT[order.status]}`}
                    >
                      {t.dineInStatus[order.status]}
                    </span>
                    {validDate && (
                      <time className="block mt-0.75 text-[0.8125rem] text-admin-muted" dateTime={placed.toISOString()}>
                        {time.format(placed)}
                      </time>
                    )}
                  </div>
                </div>
                <ul className="mt-3 mb-0 p-0 list-none">
                  {order.items.map((item, index) => (
                    <li className="flex justify-between gap-4 py-0.75 tabular-nums" key={index}>
                      <span>
                        {t.dineInOrderQuantity(item.quantity)} {item.productName}
                        {item.options.length ? ` (${item.options.join(", ")})` : ""}
                      </span>
                      <strong>{formatDineInTotal(item.lineTotalMillimes, language)}</strong>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}

      {state.loadMoreError && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-[0.8125rem]" role="alert">
          <p className="m-0 text-admin-error">{t.dineInOrdersMoreError}</p>
          <Button variant="unstyled"
            className="flex items-center gap-1.25 p-0 border-0 bg-transparent underline"
            type="button"
            onClick={() => { void controller.loadMore(); }}
            disabled={state.loadingMore}
          >
            {t.dineInOrdersRetry}
          </Button>
        </div>
      )}

      {state.nextCursor && !state.loadMoreError && (
        <Button variant="unstyled"
          type="button"
          className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 mt-4 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
          onClick={() => { void controller.loadMore(); }}
          disabled={state.loadingMore}
        >
          {state.loadingMore ? t.dineInOrdersLoadingMore : t.dineInOrdersLoadMore}
        </Button>
      )}

    </section>
  );
}

export function PreservedOrders({fetcher=fetch,standalone=false}:{fetcher?:typeof fetch; standalone?:boolean}){
  const {user,t,uiLanguage}=useAdmin();
  const [preserved,setPreserved]=useState<HistoricalOrderRecord[] | null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!user)return;
    const controller=new AbortController();
    fetcher("/api/admin/orders",{cache:"no-store",signal:controller.signal})
      .then(async response=>{
        if(!response.ok)throw new Error();
        const {orders}=await response.json();
        if(!Array.isArray(orders))throw new Error();
        if(!controller.signal.aborted)setPreserved(orders);
      })
      .catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[user,attempt,fetcher]);
  const time=new Intl.DateTimeFormat(uiLanguage+"-TN",{dateStyle:"medium",timeStyle:"short",...(standalone?{timeZone:"Africa/Tunis"}:{})});
  if(!user)return null;
  if(standalone && failed)return <div role="alert">{t.historicalOrdersError} <Button variant="outline" onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}>{t.dineInOrdersRetry}</Button></div>
  if(!preserved?.length)return standalone?<p role="status">{preserved?t.history.noLegacy:t.history.loading}</p>:null;
  return (
        <section className="mt-7.5 pt-5 border-t border-admin-line" aria-label={t.historicalOrdersPreservedHeading}>
          <h3 className="mt-0 mb-1.5 text-[1rem] font-semibold">{t.historicalOrdersPreservedHeading}</h3>
          <p className="my-4.5 text-admin-muted text-[0.8125rem] leading-[1.65]">{t.historicalOrderReadOnly}</p>
          <ol className="m-0 p-0 list-none">
            {preserved.map((order) => {
              const placed = new Date(order.createdAt);
              const validDate = !Number.isNaN(placed.getTime());
              return (
                <li className="pt-4.5 pr-0 pb-4.5 pl-0 text-[0.8125rem] border-b border-admin-line" key={order.id}>
                  <div className="flex justify-between gap-4">
                    <strong className="block text-[0.875rem] font-medium">{order.name || t.historicalOrder}</strong>
                    <div className="text-end tabular-nums">
                      {validDate && (
                        <time className="block mt-0.75 text-[0.8125rem] text-admin-muted" dateTime={placed.toISOString()}>
                          {time.format(placed)}
                        </time>
                      )}
                    </div>
                  </div>
                  <ul className="mt-3 mb-0 p-0 list-none">
                    {order.lines.map((line, index) => (
                      <li className="flex justify-between gap-4 py-0.75 tabular-nums" key={index}>
                        <span>
                          {line.quantity} × {line.name}
                          {line.options.length ? ` (${line.options.join(", ")})` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {order.notes && <p className="mt-2 mb-0 text-admin-muted leading-normal">{order.notes}</p>}
                </li>
              );
            })}
          </ol>
        </section>
  );
}
