import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { S3Client } = requireTs("@aws-sdk/client-s3");

test("all image operations use the configured private bucket", async (t) => {
  Object.assign(process.env, {
    AWS_ENDPOINT_URL_S3: "https://storage.invalid",
    AWS_ACCESS_KEY_ID: "fixture",
    AWS_SECRET_ACCESS_KEY: "fixture",
    S3_BUCKET: "fixture-bucket",
  });
  const send = t.mock.method(S3Client.prototype, "send", async () => ({}));
  const storage = requireTs("../../lib/s3-storage.ts");
  await storage.putImageObject("image", new Uint8Array(), "image/png");
  await storage.getImageObject("image");
  await storage.deleteImageObject("image");
  assert.deepEqual(send.mock.calls.map(call => call.arguments[0].input.Bucket),
    ["fixture-bucket", "fixture-bucket", "fixture-bucket"]);
});
