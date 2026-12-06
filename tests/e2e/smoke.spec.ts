import { test, expect } from "./fixtures";
import { navigateTo } from "./helpers";

test("opens the isolated local infrastructure response without browser errors", async ({ page }) => {
  const response = await navigateTo(page, "/");

  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "ClickMenu browser test" })).toBeVisible();
  await expect(page.getByText("This local response does not access application data.")).toBeVisible();
});
