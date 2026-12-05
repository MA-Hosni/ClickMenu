"use client";

import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { formatDineInTotal } from "../../../features/admin/dine-in-orders-list";
import type { DineInOrdersDashboardSummary } from "../../../features/admin/dine-in-orders-summary";

/**
 * The board's header figures. They are set in a ledger strip rather than in
 * cards: a kitchen reads numbers in a row, not in three separate boxes.
 */
export default function DineInOrdersSummary({
  summary,
}: {
  summary: DineInOrdersDashboardSummary | null;
}) {
  const { t, language } = useAdminCopy();
  const pending = summary ? summary.pendingCount : null;

  return (
    <div
      className="grid max-w-225 grid-cols-3 gap-x-7 m-0 pt-4.5 pb-4 border-y border-admin-line [@media(max-width:700px)]:grid-cols-2 [@media(max-width:700px)]:gap-x-5 [@media(max-width:700px)]:gap-y-3.5 [@media(max-width:700px)]:py-3.5"
      aria-label={t.dineInSummaryHeading}
    >
      <div className="grid content-start gap-1 min-w-0">
        <span className="text-admin-muted text-[0.75rem] font-medium">{t.dineInSummaryToConfirm}</span>
        <strong
          className={
            pending
              ? "justify-self-start w-fit pb-0.75 border-b-[3px] border-admin-attention-ink text-admin-attention-ink text-[1.75rem] font-semibold leading-[1.1] tabular-nums [@media(max-width:700px)]:text-[1.375rem] [@media(max-width:700px)]:wrap-break-word"
              : "text-[1.75rem] font-semibold leading-[1.1] tabular-nums [@media(max-width:700px)]:text-[1.375rem] [@media(max-width:700px)]:wrap-break-word"
          }
        >
          {summary ? summary.pendingCount : "—"}
        </strong>
      </div>
      <div className="grid content-start gap-1 min-w-0">
        <span className="text-admin-muted text-[0.75rem] font-medium">{t.dineInSummaryPreparing}</span>
        <strong className="text-[1.75rem] font-semibold leading-[1.1] tabular-nums [@media(max-width:700px)]:text-[1.375rem] [@media(max-width:700px)]:wrap-break-word">
          {summary ? summary.preparingCount : "—"}
        </strong>
      </div>
      <div className="grid content-start gap-1 min-w-0 [@media(max-width:700px)]:col-span-2">
        <span className="text-admin-muted text-[0.75rem] font-medium">{t.dineInSummaryToday}</span>
        <strong className="text-[1.75rem] font-semibold leading-[1.1] tabular-nums [@media(max-width:700px)]:text-[1.375rem] [@media(max-width:700px)]:wrap-break-word">
          {summary ? formatDineInTotal(summary.todayTotalMillimes, language) : "—"}
        </strong>
        {summary && (
          <small className="text-admin-muted text-[0.75rem] tabular-nums">
            {t.dineInTodaySubline(
              summary.todayDoneOrderCount,
              formatDineInTotal(summary.todayInKitchenTotalMillimes, language),
            )}
          </small>
        )}
      </div>
    </div>
  );
}
