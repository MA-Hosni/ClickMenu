import assert from "node:assert/strict";
import test from "node:test";
import { verifyDisposableImageResetTarget } from "../../scripts/disposable-image-reset-guard.mjs";

const target = {
  DATABASE_DRIVER: "postgres",
  DATABASE_URL: "postgresql://user:password@localhost:5432/clickmenu_test",
};


test("disposable image reset requires an exact target confirmation", () => {
  assert.equal(verifyDisposableImageResetTarget(undefined, target).ok, false);
  assert.equal(verifyDisposableImageResetTarget("--confirm-target=localhost/other", target).ok, false);
  assert.equal(verifyDisposableImageResetTarget("--confirm-target=localhost/clickmenu_test", target).ok, true);
});

test("disposable image reset refuses targets rejected by the development database guard", () => {
  const result = verifyDisposableImageResetTarget("--confirm-target=localhost/clickmenu_test", { ...target, CLICKMENU_DEV_DATABASE_ALLOWED_NAME: "other" });
  assert.equal(result.ok, false);
  assert.match(result.message, /guard refused/u);
});

test("checks node-postgres's effective target before any connection", () => {
  for (const query of ["?host=outside.invalid", "?dbname=other"]) {
    const result = verifyDisposableImageResetTarget("--confirm-target=localhost/clickmenu_test", {
      ...target,
      DATABASE_URL: target.DATABASE_URL + query,
    });
    assert.equal(result.ok, false);
  }
  const missingHost = verifyDisposableImageResetTarget("--confirm-target=/clickmenu_test", {
    ...target, DATABASE_URL: "postgresql:///clickmenu_test",
  });
  assert.equal(missingHost.ok, false);
});
