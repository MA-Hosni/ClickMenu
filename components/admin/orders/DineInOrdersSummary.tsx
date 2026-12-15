"use client";

import { ChevronDown } from "lucide-react";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { formatDineInTotal } from "../../../features/admin/dine-in-orders-list";
import type { DineInOrdersDashboardSummary } from "../../../features/admin/dine-in-orders-summary";

export default function DineInOrdersSummary({ summary }: { summary: DineInOrdersDashboardSummary | null }) {
  const { t, language } = useAdminCopy();
  return (
    <details className="group min-w-0 flex-1 open:basis-full">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <strong className="text-lg tabular-nums text-admin-attention-ink">{summary?.pendingCount ?? "—"}</strong>
        {t.dineInSummaryToConfirm}
        <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
        <span className="sr-only">{t.dineInSummaryHeading}</span>
      </summary>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 pb-3 text-sm text-admin-muted [overflow-wrap:anywhere]">
        <div><dt>{t.dineInSummaryPreparing}</dt><dd className="font-semibold text-admin-ink">{summary?.preparingCount ?? "—"}</dd></div>
        <div>
          <dt>{t.dineInSummaryToday}</dt>
          <dd className="flex flex-wrap gap-x-3">
            <strong className="money text-admin-ink">{summary ? formatDineInTotal(summary.todayTotalMillimes, language) : "—"}</strong>
            {summary && <span>{t.dineInTodaySubline(summary.todayDoneOrderCount, formatDineInTotal(summary.todayInKitchenTotalMillimes, language))}</span>}
          </dd>
        </div>
      </dl>
    </details>
  );
}
