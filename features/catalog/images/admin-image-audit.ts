import "server-only";
import { jsonResponse, requireAdmin, routeError, type RequestIdentity } from "../../../lib/api-security";
import type { ImageAudit } from "./image-audit";

export function createAdminImageAuditHandler(dependencies: {
  getCurrentUser(): Promise<RequestIdentity | null>;
  readImageAudit(): Promise<ImageAudit>;
}) {
  return async function GET() {
    try {
      requireAdmin(await dependencies.getCurrentUser());
      return jsonResponse(await dependencies.readImageAudit());
    } catch (error) {
      return routeError(error);
    }
  };
}
