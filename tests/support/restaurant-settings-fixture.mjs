import { createTestCatalog } from "./catalog-fixture.mjs";

export function createRestaurantSettingsFixture() {
  const catalog = createTestCatalog();
  catalog.settings = {
    name: "E2E Settings Cafe",
    tagline: "Original settings tagline",
    description: "Original settings description",
    address: "10 Baseline Road",
    hours: "Daily 8:00–18:00",
    publicUrl: "https://baseline.example.test",
  };
  catalog.revision = 1;

  const expectedSettings = {
    name: "E2E Settings Bistro",
    tagline: "Breakfast & late café",
    description: "Fresh seasonal dishes. Test-owned settings.",
    address: "25 Cedar Street, Tunis",
    hours: "Mon–Sat, 07:30–19:00",
    publicUrl: "https://menu-settings.example.test",
  };

  return { catalog, expectedSettings };
}
