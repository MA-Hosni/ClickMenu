"use client";

import { sessionChanged } from "@/features/admin/auth/session-change";

import { formatElapsed } from "../../../features/admin/i18n/elapsed";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ReceiptText } from "lucide-react";
import { useAdmin } from "../../../features/admin/AdminProvider";
import type { tableOverview } from "../../../features/admin/operations/overview";
import { formatTndPrice } from "../../../lib/money";
import { Button } from "../../ui/button";
import { Sheet, SheetContent, SheetTitle } from "../../ui/sheet";
import Settlement from "./Settlement";

type Overview = Awaited<ReturnType<typeof tableOverview>>;
type Table = Overview["tables"][number];

export default function ServiceGrid() {
  const { operationalReads, uiLanguage, t } = useAdmin();
  const c = t.service;
  const [pages, setPages] = useState([""]);
  const cursor = pages.at(-1)!;
  const [data, setData] = useState<Overview>();
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Table>();
  const opener = useRef<HTMLButtonElement>(null);
  const pending = useRef<AbortController | null>(null);
  const retryAt = useRef(0);
  const legacyPage = useRef(false);
  const restartLegacy = useRef(false);
  const retrying = useRef(false);
  const restoreFocus = useRef(false);
  const firstTable = useRef<HTMLButtonElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body) (firstTable.current ?? empty.current)?.focus();
  }, [data]);

  const refresh = useCallback(async (retry?: HTMLButtonElement) => {
    const wait = retryAt.current - Date.now();
    if (wait > 0) return wait;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const query = new URLSearchParams({ limit: "50" });
    // A cursor belongs to the contract that returned it. Only the immediate
    // restart after a rejected cursor skips the first-page capability probe.
    if (!(cursor ? legacyPage.current : restartLegacy.current)) query.set("service", "1");
    restartLegacy.current = false;
    if (cursor) query.set("cursor", cursor);
    try {
      const request = () => fetch("/api/admin/tables/overview?" + query, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      });
      let response = await request();
      if (controller.signal.aborted) return 0;
      // A pre-rollout server rejects service and cannot read a service cursor.
      if (response.status === 400 && (cursor || query.has("service"))) {
        if (cursor) {
          restartLegacy.current = query.has("service");
          setData(undefined);
          setFailed(false);
          setPages([""]);
          return 0;
        }
        query.delete("service");
        response = await request();
        if (controller.signal.aborted) return 0;
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          if (response.status === 401) sessionChanged();
          setData(undefined);
          setSelected(undefined);
        }
        retryAt.current = Date.now() + Number(response.headers.get("Retry-After") || 0) * 1000;
        throw new Error();
      }
      const next: Overview = await response.json();
      if (
        next.tables.some(
          (table) => typeof table.occupied !== "boolean" || (table.occupied && !Number.isSafeInteger(table.accepted)),
        )
      )
        throw new Error();
      if (!controller.signal.aborted) {
        restoreFocus.current = document.activeElement === retry;
        legacyPage.current = !query.has("service");
        setData(next);
        setSelected((current) =>
          current && (next.tables.find((table) => table.tableId === current.tableId) ?? current),
        );
        setFailed(false);
      }
      return 0;
    } catch {
      if (controller.signal.aborted) return 0;
      setFailed(true);
      return Math.max(5000, retryAt.current - Date.now());
    }
  }, [cursor]);

  useEffect(() => {
    const active = pending;
    operationalReads.add(refresh);
    const timer = setTimeout(refresh, 0);
    return () => {
      clearTimeout(timer);
      operationalReads.delete(refresh);
      active.current?.abort();
    };
  }, [refresh, operationalReads]);

  function navigate(next: string[]) {
    pending.current?.abort();
    setData(undefined);
    setFailed(false);
    setPages(next);
  }

  return (
    <>
      {failed && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-admin-attention-bg px-3 py-2 text-admin-attention-ink"
        >
          {data ? c.stale + " " + t.dineInChecked(new Date(data.serverTime).toLocaleTimeString(uiLanguage, { timeZone: "Africa/Tunis" })) : c.unknown}
          <Button
            variant="outline"
            className="min-h-11"
            onClick={async (event) => {
              if (retrying.current) return;
              retrying.current = true;
              try {
                await refresh(event.currentTarget);
              } finally {
                retrying.current = false;
              }
            }}
          >
            {t.retryLoading}
          </Button>
        </div>
      )}
      {!data && !failed && <p role="status">{t.tablesLoading}</p>}
      {data && !data.tables.length && (
        <p ref={empty} role="status" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-2">
          {t.tablesEmpty}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
        {data?.tables.map((table, index) => {
          const { tableId, occupied, requested, qrStatus } = table;
          const qr =
            qrStatus === "active"
              ? t.activeStatus
              : qrStatus === "inactive"
                ? t.inactiveStatus
                : qrStatus === "deleted"
                  ? t.deletedStatus
                  : c.unavailable;
          return (
            <Button
              variant="unstyled"
              key={tableId}
              ref={index === 0 ? firstTable : undefined}
              type="button"
              aria-haspopup="dialog"
              data-service-table=""
              onClick={(event) => {
                opener.current = event.currentTarget;
                setSelected(table);
              }}
              className={`flex min-w-0 cursor-pointer flex-col gap-2 rounded-lg border p-4 text-start transition-colors hover:border-admin-ink focus-visible:outline-2 focus-visible:outline-offset-2 ${requested ? "border-admin-attention-ink bg-admin-attention-bg" : occupied ? "border-admin-control bg-admin-surface" : "border-admin-line bg-admin-panel text-admin-muted"}`}
            >
              <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2">
                <strong className="text-lg font-semibold text-admin-ink">{t.dineInTable(table.label)}</strong>
                <span className="font-medium">{occupied ? c.occupied : c.available}</span>
              </span>
              {occupied && (
                <>
                  <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <span className="text-sm">{t.settlement.accepted}</span>
                      <bdi className="money max-w-full text-xl font-semibold whitespace-normal!">{formatTndPrice(table.accepted, uiLanguage)}</bdi>
                    </span>
                    {table.startedAt !== null && (
                      <bdi>{formatElapsed(data.serverTime - table.startedAt, uiLanguage)}</bdi>
                    )}
                  </span>
                  <span className="flex w-full flex-wrap justify-between gap-x-2">
                    <span>
                      {t.navOrders} · {table.count}
                    </span>
                    <span>
                      {c.work} · {table.unfinished}
                    </span>
                  </span>
                </>
              )}
              <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-x-1 text-[0.8125rem]">
                <span className={qrStatus === "active" ? "text-admin-muted" : "font-semibold text-admin-error"}>
                  QR · {qr}
                </span>
                {occupied && (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold text-admin-attention-ink ${requested ? "" : "invisible"}`}
                  >
                    <ReceiptText size={16} aria-hidden />
                    {t.billRequested}
                  </span>
                )}
              </span>
              {!occupied && <span className="text-sm underline underline-offset-4">{c.recover}</span>}
              {occupied && (
                <span className="sr-only">
                  {t.settlement.review} · {c.recover}
                </span>
              )}
            </Button>
          );
        })}
      </div>
      {data?.tables.length ? <p className="mt-4 text-sm text-admin-muted">{c.recoveryHint}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {pages.length > 1 && (
          <Button variant="outline" className="min-h-11" onClick={() => navigate(pages.slice(0, -1))}>
            {t.settlement.previous}
          </Button>
        )}
        {data?.nextCursor && (
          <Button variant="outline" className="min-h-11" onClick={() => navigate([...pages, data.nextCursor!])}>
            {t.settlement.next}
          </Button>
        )}
      </div>
      <Sheet
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined);
        }}
      >
        <SheetContent
          lang={uiLanguage}
          dir={uiLanguage === "ar" ? "rtl" : "ltr"}
          finalFocus={opener}
          closeLabel={t.close}
          className="w-full overflow-y-auto bg-admin-surface font-sans text-admin-ink [container-type:size] [overflow-wrap:anywhere] sm:w-[34rem] data-[nested-dialog-open]:after:absolute data-[nested-dialog-open]:after:inset-0 data-[nested-dialog-open]:after:bg-scrim"
        >
          <div className="border-b border-admin-line px-5 pb-3 pe-20 pt-[max(1.25rem,env(safe-area-inset-top))]">
            <SheetTitle className="font-sans text-xl font-semibold">
              {selected && t.dineInTable(selected.label)}
            </SheetTitle>
          </div>
          {selected && (
            <Settlement
              key={selected.tableId}
              tableId={selected.tableId}
              startedAt={selected.startedAt}
              visitId={selected.visitId}
              refresh={refresh}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
