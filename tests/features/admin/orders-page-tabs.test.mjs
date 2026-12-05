import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const page = readFileSync(
  new URL("../../../components/admin/orders/OrdersPage.tsx", import.meta.url),
  "utf8",
);
const tabs = readFileSync(
  new URL("../../../components/ui/tabs.tsx", import.meta.url),
  "utf8",
);

describe("admin orders system tabs", () => {
  it("uses shadcn Base UI tabs and keeps both order systems in their own panels", () => {
    assert.match(tabs, /@base-ui\/react\/tabs/u);
    assert.match(page, /<TabsTrigger\s+value="dine_in"/u);
    assert.match(page, /<TabsTrigger\s+value="historical"/u);
    assert.match(page, /<TabsContent\s+value="dine_in">\s*<DineInOrdersPanel \/>/u);
    assert.match(page, /<TabsContent\s+value="historical">\s*<HistoricalOrders \/>/u);
  });
});
