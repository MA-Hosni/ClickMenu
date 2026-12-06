import { createTestCatalog } from "./catalog-fixture.mjs";

export function createAdminMenuCatalog() {
  const catalog = createTestCatalog();
  catalog.settings = {
    name: "ClickMenu Admin E2E Cafe",
    tagline: "Admin catalog test",
    description: "Temporary test-owned catalog",
    address: "Local test address",
    hours: "Daily, test hours",
    publicUrl: "",
  };
  catalog.categories.push(
    {
      id: "e2e-drinks",
      name: { en: "Cold drinks", fr: "Boissons froides", ar: "مشروبات باردة" },
    },
    {
      id: "e2e-sides",
      name: { en: "Sides", fr: "Accompagnements", ar: "أطباق جانبية" },
    },
  );
  catalog.revision = 1;
  return catalog;
}
