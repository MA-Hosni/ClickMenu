"use client";

import { useRef, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/tabs";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../ui/sheet";

import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { useTableManagement } from "../../../features/tables/useTableManagement";
import { useAdmin } from "../../../features/admin/AdminProvider";
import Link from "next/link";
import ServiceGrid from "./ServiceGrid";
import { Input } from "../../ui/input";

export default function TablesPage({ manage = false }: { manage?: boolean }) {
  const { t, user } = useAdmin();
  if (!user) return null;
  return (
    <section className="min-w-0 [overflow-wrap:anywhere]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-sans text-2xl font-semibold tracking-tight">{manage ? t.titleTables : t.service.title}</h2>
        <Link href={manage ? "?manage=0" : "?manage=1"} prefetch={false}
          className="inline-flex min-h-11 items-center rounded-md border border-admin-control px-4 font-medium hover:bg-admin-panel">
          {manage ? t.service.service : t.service.manage}
        </Link>
      </div>
      {manage ? <Management /> : <ServiceGrid />}
    </section>
  );
}

function Management() {
  const { t, language } = useAdminCopy();
  const { saved } = useAdmin();
  const [copied, setCopied] = useState(false);
  const {
    tables, labels, setLabels, newLabel, setNewLabel, selectedQr, qrDrawerOpen, setQrDrawerOpen, pendingRotation,
    recoveryMessage, loading, loadFailed, retryLoad, saving, error, currentQrSvg, canCreate, createTable, updateTable,
    deleteQr, submitRotation, rotateQr, activateTable, generateQr, recoverLatestQr,
  } = useTableManagement();

  const [includeInactive, setIncludeInactive] = useState(false);
  const visibleTables = tables.filter(table => includeInactive || table.qrStatus === "active");

  // A pending request disables the opener before the sheet mounts.
  const opener = useRef<HTMLButtonElement>(null);
  const savedTab = useRef<HTMLButtonElement>(null);

  function downloadQr() {
    if (!currentQrSvg || !selectedQr) return;
    const objectUrl = URL.createObjectURL(new Blob([currentQrSvg], { type: "image/svg+xml;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${selectedQr.label.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "table"}-qr.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
  async function copyQrUrl() {
    if (!selectedQr) return;
    try {
      await navigator.clipboard.writeText(selectedQr.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <section className="min-w-0 [overflow-wrap:anywhere]">
      <p className="text-sm bg-admin-notice-bg rounded-[6px] px-4 py-3.5 leading-[1.6] mb-6">{t.qrRecoveryHelp}</p>
      {loadFailed && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-admin-error-bg px-4 py-3 text-sm text-admin-error">
          <span>{t.tablesLoadError}</span>
          <Button type="button" variant="outline" disabled={saving} onClick={retryLoad}>{t.retryLoading}</Button>
        </div>
      )}
      {error && (
        <p
          className="flex flex-wrap items-start justify-between gap-2.5 text-admin-error bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-sm"
          role="alert"
        >
          {error}
        </p>
      )}
      {recoveryMessage && (
        <p className="text-sm bg-admin-notice-bg rounded-[6px] px-4 py-3.5 leading-[1.6] mb-6" role="status">
          {recoveryMessage}
        </p>
      )}
      {pendingRotation && (
        <Button variant="unstyled"
          className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-sm font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
          type="button"
          disabled={saving}
          onClick={(event) => { opener.current = event.currentTarget; void submitRotation(pendingRotation); }}
        >
          {t.recoverTableQr}
        </Button>
      )}
      <Tabs defaultValue="create" className="w-full">
        <TabsList aria-label={t.qrWorkspaceTabs} className="flex flex-wrap w-fit max-w-full gap-1 rounded-lg border border-admin-line bg-admin-panel p-1 mb-6">
          <TabsTrigger value="create" className="min-h-11 min-w-0 flex-1 rounded-md px-3 py-2 text-sm text-admin-muted sm:flex-none outline-none focus-visible:ring-2 focus-visible:ring-admin-accent data-active:bg-admin-ink data-active:text-admin-on-ink">{t.createQrTab}</TabsTrigger>
          <TabsTrigger ref={savedTab} value="tables" className="min-h-11 min-w-0 flex-1 rounded-md px-3 py-2 text-sm text-admin-muted sm:flex-none outline-none focus-visible:ring-2 focus-visible:ring-admin-accent data-active:bg-admin-ink data-active:text-admin-on-ink">{t.savedTablesTab}</TabsTrigger>
        </TabsList>
        <TabsContent value="create" className="outline-none focus-visible:ring-2 focus-visible:ring-admin-accent rounded-lg">
          <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] gap-7 items-start [@media(max-width:850px)]:grid-cols-1">
            <div className="min-w-0 pt-1">
              <h2 className="text-xl font-semibold leading-snug tracking-normal">{t.createQrHeading}</h2>
              <p className="mt-2 mb-6 max-w-[38rem] text-sm leading-6 text-admin-muted">{t.createQrIntro}</p>
              <form className="max-w-[42rem]" onSubmit={createTable}>
                <label className="block text-sm font-medium">
                  {t.tableLabelField}
                  <Input className="block w-full mt-2 min-h-11 border border-admin-control rounded-md bg-admin-surface px-3 py-2.5 text-admin-ink text-sm outline-offset-2" value={newLabel} maxLength={40} onChange={(event) => setNewLabel(event.target.value)} required />
                </label>
                <p className="mt-2 mb-5 text-xs leading-5 text-admin-muted">{t.createQrHint}</p>
                <Button variant="unstyled" className="inline-flex items-center justify-center gap-2 rounded-md border border-transparent bg-admin-ink text-admin-on-ink min-h-10 px-4 py-2 text-sm font-medium hover:bg-admin-ink-hover disabled:opacity-50" type="submit" disabled={!canCreate}>{t.createTable}</Button>
              </form>
              {selectedQr && <div className="mt-6 flex flex-wrap items-center gap-3">
                <span dir="ltr" className="min-w-0 basis-full select-all text-sm leading-5 text-admin-muted [overflow-wrap:anywhere]">{selectedQr.url}</span>
                <Button variant="unstyled" className="rounded-md border border-admin-control bg-admin-surface px-3 py-2 text-sm hover:bg-admin-panel" type="button" disabled={!currentQrSvg} onClick={downloadQr}>{t.downloadTableQr}</Button>
                <Button variant="unstyled" className="rounded-md bg-admin-ink px-3 py-2 text-sm text-admin-on-ink hover:bg-admin-ink-hover" type="button" disabled={!currentQrSvg} onClick={() => window.print()}>{t.printTableQr}</Button>
              </div>}
            </div>
            <div className="grid min-w-0 grid-cols-1 justify-items-center content-center gap-4 rounded-lg bg-admin-panel p-3 sm:min-h-[28rem] sm:p-6" data-table-qr-section aria-label={t.tableQrReady}>
              {selectedQr ? <div className="grid min-w-0 w-full max-w-80 grid-cols-1 [overflow-wrap:anywhere] justify-items-center gap-3 border border-admin-line bg-admin-surface px-4 py-6 text-center sm:px-7 text-admin-ink shadow-sm" data-table-qr-card>
                <strong className="font-serif text-lg">{saved.settings.name}</strong>
                <span className="text-sm text-admin-muted">{t.tableQrReady}</span>
                <h3 className="font-sans text-xl font-semibold tracking-normal">{selectedQr.label}</h3>
                <div className="w-full max-w-[15rem] [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" data-table-qr-code aria-label={t.tableQrAlt}>{currentQrSvg ? <div dangerouslySetInnerHTML={{ __html: currentQrSvg }} /> : <span role="status">{t.qrPreparing}</span>}</div>
                <span className="text-xs text-admin-muted">{selectedQr.recovered ? t.qrRecoveredLabel : t.qrNewLabel}</span>
              </div> : <div className="max-w-xs py-8 text-center">
                <div className="mx-auto mb-5 grid size-16 place-items-center border border-admin-control bg-admin-surface text-admin-muted" aria-hidden="true"><span className="text-3xl">▦</span></div>
                <h3 className="font-sans text-lg font-semibold tracking-normal">{t.qrPreviewTitle}</h3>
                <p className="mt-2 text-sm leading-6 text-admin-muted">{t.qrPreviewIntro}</p>
              </div>}
            </div>
          </div>
        </TabsContent>
        <TabsContent value="tables" className="outline-none focus-visible:ring-2 focus-visible:ring-admin-accent rounded-lg">
      {tables.some(table => table.qrStatus !== "active") && (
        <label className="mb-3 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-admin-muted">
          <input type="checkbox" checked={includeInactive} onChange={event => setIncludeInactive(event.target.checked)} />
          {t.inactiveStatus} · {t.deletedStatus}
        </label>
      )}
      {loading ? (
        <p role="status">{t.tablesLoading}</p>
      ) : loadFailed ? null : visibleTables.length === 0 ? (
        <div className="border border-dashed border-admin-control px-6 py-12 text-center"><h2 className="font-sans text-lg font-semibold tracking-normal">{t.tablesEmpty}</h2><p className="mt-2 text-sm text-admin-muted">{t.tablesEmptyHint}</p></div>
      ) : (
        <div className="grid grid-cols-2 gap-4 [@media(max-width:900px)]:grid-cols-1">
          {visibleTables.map((table) => (
            <article
              className="grid min-w-0 grid-cols-1 content-start gap-4 bg-admin-panel p-5 border border-admin-line rounded-lg"
              key={table.id}
            >
              <div className="flex items-start justify-between gap-3 border-b border-admin-line pb-4">
                <div><h2 className="font-sans text-lg font-semibold tracking-normal">{table.label}</h2></div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", table.qrStatus === "active" ? "bg-admin-success-bg text-admin-on" : table.qrStatus === "inactive" ? "bg-admin-notice-bg text-admin-muted" : "bg-admin-error-bg text-admin-muted")}>
                  {table.qrStatus === "active" ? t.activeStatus : table.qrStatus === "inactive" ? t.inactiveStatus : t.deletedStatus}
                </span>
              </div>
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void updateTable(table, { label: labels[table.id] });
                }}
              >
                <label className="block flex-[1_1_12rem] text-sm font-medium">
                  {t.tableLabelField}
                  <Input
                    className="block w-full mt-2 min-h-10 border border-admin-control rounded-[6px] bg-admin-surface px-3 py-2.5 text-admin-ink text-[0.875rem] outline-offset-2 [@media(max-width:640px)]:min-h-11 [@media(max-width:640px)]:text-[1rem]"
                    value={labels[table.id] ?? table.label}
                    maxLength={40}
                    onChange={(event) =>
                      setLabels((current) => ({ ...current, [table.id]: event.target.value }))
                    }
                    required
                  />
                </label>
                <Button variant="unstyled"
                  className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-sm font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                  type="submit"
                  disabled={saving || labels[table.id] === table.label}
                >
                  {t.saveTable}
                </Button>
              </form>
              <div className="flex flex-wrap items-center gap-2">
                {table.qrStatus === "active" ? (
                  <>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 border-0 bg-transparent py-2 text-admin-ink text-sm hover:underline"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={() => { if (window.confirm(t.service.deactivate)) void updateTable(table, { isActive: false }); }}
                    >
                      {t.deactivateTable}
                    </Button>
                    <Button variant="unstyled"
                      className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-sm font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={(event) => { opener.current = event.currentTarget; void rotateQr(table); }}
                    >
                      {t.rotateTableQr}
                    </Button>
                  </>
                ) : table.qrStatus === "inactive" ? (
                  <>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 border-0 bg-transparent py-2 text-admin-ink text-sm hover:underline"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={(event) => { opener.current = event.currentTarget; void activateTable(table); }}
                    >
                      {t.activateTable}
                    </Button>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 border-0 bg-transparent py-2 text-admin-ink text-sm hover:underline"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={() => void deleteQr(table)}
                    >
                      {t.deleteTableQr}
                    </Button>
                  </>
                ) : (
                  <Button variant="unstyled"
                    className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-sm font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                    type="button"
                    disabled={saving || Boolean(pendingRotation)}
                    onClick={(event) => { opener.current = event.currentTarget; void generateQr(table); }}
                  >
                    {t.generateTableQr}
                  </Button>
                )}
                {table.qrStatus === "active" && table.qrVersion > 1 && (
                  <Button variant="unstyled"
                    className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-sm font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                    type="button"
                    disabled={saving || Boolean(pendingRotation)}
                    onClick={(event) => { opener.current = event.currentTarget; void recoverLatestQr(table); }}
                  >
                    {t.recoverLatestQr}
                  </Button>
                )}
              </div>
              {table.qrStatus === "active" && selectedQr?.tableId === table.id && selectedQr.version === table.qrVersion && (
                <label className="grid gap-1 text-sm text-admin-muted">
                  <span>{t.lastQrLink} <bdi>{selectedQr.version}</bdi></span>
                  <input dir="ltr" readOnly value={selectedQr.url} onFocus={event => event.target.select()}
                    className="min-h-11 w-full min-w-0 rounded-md border border-admin-line bg-admin-surface px-3 text-admin-ink" />
                </label>
              )}
            </article>
          ))}
        </div>
      )}
        </TabsContent>
      </Tabs>
      <Sheet open={qrDrawerOpen} onOpenChange={setQrDrawerOpen}>
        {selectedQr && (
          <SheetContent
            side="right"
            finalFocus={() => opener.current?.isConnected ? opener.current : savedTab.current}
            showCloseButton={false}
            closeLabel={t.close}
            lang={language}
            dir={language === "ar" ? "rtl" : "ltr"}
            className="w-[min(30rem,100vw)] max-w-screen h-dvh overflow-y-auto border-admin-line! bg-admin-surface! text-admin-ink"
          >
            <SheetHeader className="flex-none flex-row items-start justify-between gap-3 border-b border-admin-line px-6 py-5">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <SheetTitle className="font-sans text-xl font-semibold tracking-normal">{selectedQr.label}</SheetTitle>
                <SheetDescription className="mt-1 text-admin-muted">{t.qrDrawerDescription}</SheetDescription>
              </div>
              <SheetClose render={<Button variant="outline" size="icon" className="size-11 shrink-0" aria-label={t.closeQrDrawer}><X size={18} aria-hidden="true" /></Button>} />
            </SheetHeader>
            <div className="grid grid-cols-1 justify-items-center gap-4 px-4 py-5 sm:px-6">
              <div className="grid min-w-0 w-full max-w-80 grid-cols-1 [overflow-wrap:anywhere] justify-items-center gap-3 border border-admin-line bg-white px-7 py-7 text-center text-[#252b20]" data-table-qr-card>
                <strong className="font-serif text-lg">{saved.settings.name}</strong>
                <span className="text-sm">{t.tableQrReady}</span>
                <h2 className="font-sans text-xl font-semibold tracking-normal">{selectedQr.label}</h2>
                <div className="w-full max-w-[15rem] [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" data-table-qr-code role="img" aria-label={t.tableQrAlt}>
                  {currentQrSvg ? <div dangerouslySetInnerHTML={{ __html: currentQrSvg }} /> : <span role="status">{t.qrPreparing}</span>}
                </div>
                <span className="text-xs">{selectedQr.recovered ? t.qrRecoveredLabel : t.qrNewLabel}</span>
              </div>
              <div className="w-full">
                <label htmlFor="table-qr-url" className="mb-2 block text-sm font-medium">{t.tableQrUrlLabel}</label>
                <div className="flex min-w-0 rounded-md border border-admin-control bg-admin-surface">
                  <input id="table-qr-url" dir="ltr" readOnly value={selectedQr.url} className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-admin-ink outline-none" />
                  <Button variant="outline" size="icon" className="m-1 size-11 shrink-0" type="button" onClick={() => void copyQrUrl()} aria-label={copied ? t.copiedQrUrl : t.copyQrUrl}>{copied ? <Check size={16} /> : <Copy size={16} />}</Button>
                </div>
                <p className="mt-1 text-sm text-admin-muted" role="status">{copied ? t.copiedQrUrl : ""}</p>
              </div>
              <div className="flex w-full flex-wrap justify-center gap-2">
                <Button variant="default" type="button" onClick={downloadQr} disabled={!currentQrSvg}>{t.downloadTableQr}</Button>
                <Button variant="outline" type="button" onClick={() => window.print()} disabled={!currentQrSvg}>{t.printTableQr}</Button>
                <Button variant="outline" type="button" onClick={() => void copyQrUrl()}>{copied ? t.copiedQrUrl : t.copyQrUrl}</Button>
              </div>
            </div>
          </SheetContent>
        )}
      </Sheet>
    </section>
  );
}
