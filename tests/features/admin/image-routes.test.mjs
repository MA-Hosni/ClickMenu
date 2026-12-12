import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import "tsx/cjs";

const require = createRequire(import.meta.url);

test("image route distinguishes anonymous, valid provisional session and public attachment", async (t) => {
  const { getSessionUser, sessionCookie, sha256 } = require("../../../features/admin/auth/session.ts");
  const token = "ab".repeat(32);
  const validHash = await sha256(token);
  let cookie = null;
  let attached = false;
  for (const [path, exports] of [
    ["../../../app/auth.ts", {
      getCurrentUser: () => getSessionUser({
        getSessionUser: async (hash) => hash === validHash ? { name: "Admin" } : null,
      }, cookie),
    }],
    ["../../../features/catalog/images/image-store.ts", {
      saveImage: async () => ({ imageId: "a".repeat(32) }),
      readImage: async (_id, allowProvisional) => attached || allowProvisional
        ? { bytes: new Uint8Array([1, 2, 3]), contentType: "image/png", provisional: !attached }
        : null,
    }],
  ]) {
    const filename = require.resolve(path);
    const previous = require.cache[filename];
    require.cache[filename] = { id: filename, filename, loaded: true, exports };
    t.after(() => { if (previous) require.cache[filename] = previous; else delete require.cache[filename]; });
  }
  const { GET } = require("../../../app/api/images/[id]/route.ts");
  const upload = require("../../../app/api/admin/images/route.ts");
  const fetchImage = () => GET(new Request("https://menu.example/api/images/" + "a".repeat(32)), {
    params: Promise.resolve({ id: "a".repeat(32) }),
  });
  assert.equal((await fetchImage()).status, 404);
  cookie = sessionCookie(token, true).split(";")[0];
  const preview = await fetchImage();
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("cache-control"), "private, no-store");
  assert.equal(upload.GET, undefined);
  assert.equal(typeof upload.POST, "function");
  attached = true;
  cookie = null;
  const publicImage = await fetchImage();
  assert.equal(publicImage.status, 200);
  assert.equal(publicImage.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(publicImage.headers.get("content-security-policy"), "default-src 'none'; sandbox");
});
