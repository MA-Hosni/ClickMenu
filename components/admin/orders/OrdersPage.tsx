"use client";

import { useState } from "react";
import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/tabs";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import DineInOrdersPanel from "./DineInOrdersPanel";
import HistoricalOrders from "./HistoricalOrders";

type OrderSystem = "dine_in" | "historical";

const SWITCH_BUTTON =
  "min-h-11 px-2.5 sm:px-4 py-[6px] border-0 rounded-[6px] bg-transparent text-admin-muted text-[0.8125rem] font-medium focus-visible:outline-offset-[2px]";

/**
 * Two different order systems live in the same database: the live
 * registered-table orders and the preserved records of the previous one.
 * They are read separately so the two never mix on screen.
 */
export default function OrdersPage() {
  const { t } = useAdminCopy();
  const [system, setSystem] = useState<OrderSystem>("dine_in");

  return (
    <div className="mx-auto max-w-[90rem] pb-[env(safe-area-inset-bottom)] max-sm:-mt-3">
      <Tabs
        value={system}
        onValueChange={(value) => {
          if (value === "dine_in" || value === "historical") setSystem(value);
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h1 className="font-sans text-xl font-semibold tracking-tight sm:text-2xl">{t.titleOrders}</h1>
          <TabsList
            className="inline-flex max-w-full [overflow-wrap:anywhere] rounded-md bg-admin-quiet-bg"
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
        </div>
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
