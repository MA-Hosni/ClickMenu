"use client";

import { useState } from "react";
import { cn } from "cn";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import DineInOrdersPanel from "./DineInOrdersPanel";
import HistoricalOrders from "./HistoricalOrders";

type OrderSystem = "dine_in" | "historical";

const SWITCH_BUTTON =
  "min-h-[38px] px-[14px] py-[6px] border-0 rounded-[6px] bg-transparent text-admin-muted text-[0.8125rem] font-medium focus-visible:outline-offset-[2px]";

/**
 * Two different order systems live in the same database: the live
 * registered-table orders and the preserved records of the previous one.
 * They are read separately so the two never mix on screen.
 */
export default function OrdersPage() {
  const { t } = useAdminCopy();
  const [system, setSystem] = useState<OrderSystem>("dine_in");

  return (
    <div className="block">
      <div
        className="inline-flex gap-0.75 m-0 mb-5.5 p-0.75 border border-admin-line rounded-[8px] bg-admin-quiet-bg"
        role="group"
        aria-label={t.orderSystemsLabel}
      >
        <button
          type="button"
          aria-pressed={system === "dine_in"}
          className={cn(
            SWITCH_BUTTON,
            system === "dine_in" ? "bg-admin-ink text-admin-on-ink" : "hover:text-admin-ink",
          )}
          onClick={() => setSystem("dine_in")}
        >
          {t.dineInOrdersTab}
        </button>
        <button
          type="button"
          aria-pressed={system === "historical"}
          className={cn(
            SWITCH_BUTTON,
            system === "historical" ? "bg-admin-ink text-admin-on-ink" : "hover:text-admin-ink",
          )}
          onClick={() => setSystem("historical")}
        >
          {t.historicalOrdersTab}
        </button>
      </div>
      {system === "dine_in" ? <DineInOrdersPanel /> : <HistoricalOrders />}
    </div>
  );
}
