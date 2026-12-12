import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import "../support/register-types.mjs";

const require = createRequire(import.meta.url);
const { metadataOrigin } = require("../../lib/metadata-origin.ts");

test("Vercel Preview resolves an uploaded Open Graph image against the deployment host", () => {
  const env = { VERCEL_ENV: "preview", VERCEL_URL: "clickmenu-branch.vercel.app" };
  for (const siteUrl of [undefined, "https://clickmenu.example"]) {
    const base = metadataOrigin({ ...env, SITE_URL: siteUrl });
    assert.equal(new URL("/api/images/example", base).href, "https://clickmenu-branch.vercel.app/api/images/example");
  }
});

test("production and local metadata keep their configured or local origin", () => {
  assert.equal(metadataOrigin({
    VERCEL_ENV: "production", VERCEL_URL: "clickmenu-build.vercel.app", SITE_URL: "https://clickmenu.example",
  }).origin, "https://clickmenu.example");
  assert.equal(metadataOrigin({}).origin, "http://localhost:3000");
});

test("Preview falls back to SITE_URL when the deployment hostname is missing or invalid", () => {
  for (const host of [undefined, "https://clickmenu.vercel.app", "clickmenu.vercel.app@other.example"]) {
    assert.equal(metadataOrigin({
      VERCEL_ENV: "preview", VERCEL_URL: host, SITE_URL: "https://clickmenu.example",
    }).origin, "https://clickmenu.example");
  }
});
