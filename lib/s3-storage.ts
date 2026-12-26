import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const REGION = process.env.AWS_REGION || "eu-central-1";
const BUCKET = process.env.S3_BUCKET?.trim() || "uploads";

let client: S3Client | undefined;

function getClient(): S3Client {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey)
    throw new Error("S3 object storage is not configured.");
  if (!client) {
    client = new S3Client({
      endpoint,
      region: REGION,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }
  return client;
}

export async function putImageObject(
  key: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }),
    { abortSignal: AbortSignal.timeout(15_000) },
  );
}

export async function getImageObject(
  key: string,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const response = await getClient().send(
      new GetObjectCommand({ Bucket: BUCKET, Key: key }),
      { abortSignal: signal },
    );
    if (!response.Body) return null;
    const body = response.Body;
    // SDK request cancellation alone may stop at response headers.
    const cancel = () => {
      if ("destroy" in body) body.destroy(new Error("Image read timed out"));
    };
    signal?.addEventListener("abort", cancel, { once: true });
    let received;
    try {
      if (signal?.aborted) {
        if ("destroy" in body) body.destroy();
        signal.throwIfAborted();
      }
      received = await body.transformToByteArray();
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
    const bytes: Uint8Array<ArrayBuffer> = new Uint8Array(received.byteLength);
    bytes.set(received);
    return bytes;
  } catch (error) {
    if (
      error instanceof Error &&
      (("$metadata" in error &&
        (error as Error & { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode === 404) ||
        error.name === "NoSuchKey")
    )
      return null;
    throw error;
  }
}

export async function deleteImageObject(key: string): Promise<void> {
  try {
    await getClient().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal: AbortSignal.timeout(4_000) });
  } catch (error) {
    if (error instanceof Error && (
      error.name === "NoSuchKey" || error.name === "NotFound" ||
      ("$metadata" in error && (error as Error & { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404)
    )) return;
    throw error;
  }
}
