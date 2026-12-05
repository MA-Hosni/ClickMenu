"use client";

import { Button } from "@/components/ui/button";

import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { useTableManagement } from "../../../features/tables/useTableManagement";
import { Input } from "../../ui/input";

export default function TablesPage() {
  const { t } = useAdminCopy();
  const {
    tables, labels, setLabels, newLabel, setNewLabel, selectedQr, pendingRotation,
    recoveryMessage, loading, saving, error, currentQrSvg, createTable, updateTable,
    deleteQr, submitRotation, rotateQr, generateQr, recoverLatestQr,
  } = useTableManagement();

  function downloadQr() {
    if (!currentQrSvg || !selectedQr) return;
    const objectUrl = URL.createObjectURL(new Blob([currentQrSvg], { type: "image/svg+xml;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${selectedQr.label.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "table"}-qr.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
  return (
    <section>
      <form
        className="grid grid-cols-[minmax(12rem,1fr)_auto] items-end gap-3 bg-admin-panel p-4 mb-4 border border-admin-line rounded-[0.75rem]"
        onSubmit={createTable}
      >
        <label className="block text-[0.8125rem] font-medium mb-5">
          {t.tableLabelField}
          <Input
            className="block w-full mt-2 min-h-10 border border-admin-control rounded-[6px] bg-admin-surface px-3 py-2.5 text-admin-ink text-[0.875rem] outline-offset-2 [@media(max-width:640px)]:min-h-11 [@media(max-width:640px)]:text-[1rem]"
            value={newLabel}
            maxLength={40}
            onChange={(event) => setNewLabel(event.target.value)}
            required
          />
        </label>
        <Button variant="unstyled"
          className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-transparent bg-admin-ink text-admin-on-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-ink-hover disabled:bg-admin-disabled-bg disabled:text-admin-disabled-ink"
          type="submit"
          disabled={saving || !newLabel.trim()}
        >
          {t.createTable}
        </Button>
      </form>

      <p className="text-[0.8125rem] bg-admin-notice-bg rounded-[6px] px-4 py-3.5 leading-[1.6] mb-6">{t.qrRecoveryHelp}</p>
      {error && (
        <p
          className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-[0.8125rem]"
          role="alert"
        >
          {error}
        </p>
      )}
      {recoveryMessage && (
        <p className="text-[0.8125rem] bg-admin-notice-bg rounded-[6px] px-4 py-3.5 leading-[1.6] mb-6" role="status">
          {recoveryMessage}
        </p>
      )}
      {pendingRotation && (
        <Button variant="unstyled"
          className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
          type="button"
          disabled={saving}
          onClick={() => void submitRotation(pendingRotation)}
        >
          {t.recoverTableQr}
        </Button>
      )}
      {loading ? (
        <p role="status">{t.tablesLoading}</p>
      ) : tables.length === 0 ? (
        <p className="p-6 text-center">{t.tablesEmpty}</p>
      ) : (
        <div className="grid gap-3">
          {tables.map((table) => (
            <article
              className="grid grid-cols-[minmax(14rem,1fr)_minmax(15rem,auto)] items-end gap-4 bg-admin-panel p-4 border border-admin-line rounded-[0.75rem] [@media(max-width:700px)]:grid-cols-[1fr]"
              key={table.id}
            >
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void updateTable(table, { label: labels[table.id] });
                }}
              >
                <label className="block flex-[1_1_12rem] text-[0.8125rem] font-medium mb-5">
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
                  className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                  type="submit"
                  disabled={saving || labels[table.id] === table.label}
                >
                  {t.saveTable}
                </Button>
              </form>
              <div className="flex flex-wrap items-end justify-end gap-3 [@media(max-width:700px)]:justify-start">
                <span
                  className={
                    table.qrStatus === "active"
                      ? "text-[0.875rem] font-semibold text-[#417447]"
                      : "text-[0.875rem] font-semibold text-admin-muted"
                  }
                >
                  {table.qrStatus === "active" ? t.activeStatus : table.qrStatus === "inactive" ? t.inactiveStatus : t.deletedStatus}
                </span>
                {table.qrStatus === "active" ? (
                  <>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 border-0 bg-transparent py-2 text-admin-ink text-[0.8125rem] hover:underline"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={() => void updateTable(table, { isActive: false })}
                    >
                      {t.deactivateTable}
                    </Button>
                    <Button variant="unstyled"
                      className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={() => void rotateQr(table)}
                    >
                      {t.rotateTableQr}
                    </Button>
                  </>
                ) : table.qrStatus === "inactive" ? (
                  <>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 border-0 bg-transparent py-2 text-admin-ink text-[0.8125rem] hover:underline"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={() => void updateTable(table, { isActive: true })}
                    >
                      {t.activateTable}
                    </Button>
                    <Button variant="unstyled"
                      className="inline-flex items-center gap-1.75 border-0 bg-transparent py-2 text-admin-ink text-[0.8125rem] hover:underline"
                      type="button"
                      disabled={saving || Boolean(pendingRotation)}
                      onClick={() => void deleteQr(table)}
                    >
                      {t.deleteTableQr}
                    </Button>
                  </>
                ) : (
                  <Button variant="unstyled"
                    className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                    type="button"
                    disabled={saving || Boolean(pendingRotation)}
                    onClick={() => void generateQr(table)}
                  >
                    {t.generateTableQr}
                  </Button>
                )}
                {table.qrStatus === "active" && table.qrVersion > 1 && (
                  <Button variant="unstyled"
                    className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
                    type="button"
                    disabled={saving || Boolean(pendingRotation)}
                    onClick={() => void recoverLatestQr(table)}
                  >
                    {t.recoverLatestQr}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {selectedQr && (
        <section className="mt-8" data-table-qr-section aria-label={t.tableQrReady}>
          <div className="flex flex-wrap items-end justify-end gap-3 mb-4">
            <Button variant="unstyled"
              className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink"
              type="button"
              disabled={!currentQrSvg}
              onClick={downloadQr}
            >
              {t.downloadTableQr}
            </Button>
            <Button variant="unstyled"
              className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-transparent bg-admin-ink text-admin-on-ink min-h-9.5 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-ink-hover disabled:bg-admin-disabled-bg disabled:text-admin-disabled-ink"
              type="button"
              disabled={!currentQrSvg}
              onClick={() => window.print()}
            >
              {t.printTableQr}
            </Button>
          </div>
          <div
            className="grid w-[min(100%,26rem)] mx-auto justify-items-center gap-2 bg-white p-8 text-[#252b20] text-center border border-[#e5e7df] rounded-[1rem]"
            data-table-qr-card
          >
            <strong className="text-[1.5rem] tracking-[0.08em] uppercase">The Hood</strong>
            <span>{t.tableQrReady}</span>
            <h2 className="my-1 text-[2rem]">{selectedQr.label}</h2>
            <span>{selectedQr.recovered ? t.qrRecoveredLabel : t.qrNewLabel}</span>
            <div
              className="w-[min(100%,20rem)] p-3 [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
              data-table-qr-code
              aria-label={t.tableQrAlt}
            >
              {currentQrSvg ? <div dangerouslySetInnerHTML={{ __html: currentQrSvg }} /> : <span role="status">{t.tablesLoading}</span>}
            </div>
            <span className="max-w-full wrap-break-word text-[0.7rem]">{selectedQr.url}</span>
          </div>
        </section>
      )}
    </section>
  );
}
