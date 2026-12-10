import assert from "node:assert/strict";
import test from "node:test";
import { verifyDisposableImageResetTarget } from "../../scripts/disposable-image-reset-guard.mjs";

const target = {
  DATABASE_DRIVER: "postgres",
  DATABASE_URL: "postgresql://user:password@localhost:5432/clickmenu_test",
};
const allowed = () => ({ ok: true });

test("disposable image reset requires an exact target confirmation", () => {
  assert.equal(verifyDisposableImageResetTarget(undefined, target, allowed).ok, false);
  assert.equal(verifyDisposableImageResetTarget("--confirm-target=localhost/other", target, allowed).ok, false);
  assert.equal(verifyDisposableImageResetTarget("--confirm-target=localhost/clickmenu_test", target, allowed).ok, true);
});

test("disposable image reset refuses targets rejected by the development database guard", () => {
  const result = verifyDisposableImageResetTarget("--confirm-target=localhost/clickmenu_test", target, () => ({ ok: false }));
  assert.equal(result.ok, false);
  assert.match(result.message, /guard refused/u);
});
