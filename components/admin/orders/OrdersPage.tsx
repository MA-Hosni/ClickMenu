"use client";

import { useState } from "react";
import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/tabs";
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
      <Tabs
        value={system}
        onValueChange={(value) => {
          if (value === "dine_in" || value === "historical") setSystem(value);
        }}
      >
        <TabsList
          className="inline-flex gap-0.75 m-0 mb-5.5 p-0.75 border border-admin-line rounded-[8px] bg-admin-quiet-bg"
          aria-label={t.orderSystemsLabel}
        >
          <TabsTrigger
            value="dine_in"
            className={cn(
              SWITCH_BUTTON,
              system === "dine_in" ? "bg-admin-ink text-admin-on-ink" : "hover:text-admin-ink",
            )}
          >
            {t.dineInOrdersTab}
          </TabsTrigger>
          <TabsTrigger
            value="historical"
            className={cn(
              SWITCH_BUTTON,
              system === "historical" ? "bg-admin-ink text-admin-on-ink" : "hover:text-admin-ink",
            )}
          >
            {t.historicalOrdersTab}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="dine_in">
          <DineInOrdersPanel />
        </TabsContent>
        <TabsContent value="historical">
          <HistoricalOrders />
        </TabsContent>
      </Tabs>
    </div>
  );
}
