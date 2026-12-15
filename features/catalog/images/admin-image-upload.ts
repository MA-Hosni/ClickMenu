import {
  assertSameOrigin,
  jsonResponse,
  readBoundedBytes,
  requireAdmin,
  requireSecureTransport,
  routeError,
} from "../../../lib/api-security";
import { MAX_IMAGE_BYTES, assertImage, type ImageType } from "./images";
import type { RequestIdentity } from "../../../lib/api-security";
import { TerminalImageUploadError } from "./image-storage";

export function createAdminImageUploadHandler(dependencies: {
  getCurrentUser: () => Promise<RequestIdentity | null>;
  saveImage: (
    bytes: Uint8Array,
    contentType: ImageType,
    idempotencyKey: string,
  ) => Promise<{ imageId: string }>;
}) {
  return async function POST(request: Request): Promise<Response> {
    try {
      requireSecureTransport(request);
      requireAdmin(await dependencies.getCurrentUser());
      assertSameOrigin(request);
      const bytes = await readBoundedBytes(request, MAX_IMAGE_BYTES);
      return jsonResponse(
        await dependencies.saveImage(bytes, await assertImage(bytes), request.headers.get("Idempotency-Key") ?? ""),
        201,
      );
    } catch (error) {
      if (error instanceof TerminalImageUploadError)
        return jsonResponse({ error: error.message, code: "image_upload_terminal" }, 409);
      return routeError(error, "image");
    }
  };
}
