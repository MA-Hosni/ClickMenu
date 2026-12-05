import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const panel = readFileSync(
  new URL("../../../components/admin/orders/DineInOrdersPanel.tsx", import.meta.url),
  "utf8",
);
const sheet = readFileSync(
  new URL("../../../components/ui/sheet.tsx", import.meta.url),
  "utf8",
);

describe("dine-in orders panel composition", () => {
  it("keeps the board mounted when the closed detail sheet returns null", () => {
    const boardStart = panel.indexOf('<section aria-label={t.dineInOrdersHeading}>');
    const boardEnd = panel.indexOf("</section>", boardStart);
    const sheetStart = panel.indexOf('<Sheet open={selectedOrderId !== null}');
    const sheetEnd = panel.indexOf("</Sheet>", sheetStart);

    assert.match(sheet, /if \(phase === "closed"\) return null;/u);
    assert.ok(boardStart >= 0);
    assert.ok(boardEnd > boardStart);
    assert.ok(sheetStart > boardEnd);
    assert.ok(sheetEnd > sheetStart);
    assert.match(panel.slice(sheetStart, sheetEnd), /<DineInOrderDetailDrawer/u);
  });
});
