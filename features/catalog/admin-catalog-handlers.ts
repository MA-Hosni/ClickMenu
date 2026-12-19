import "server-only";

import {
  ApiError,
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireAdmin,
  requireSecureTransport,
  routeError,
  type RequestIdentity,
} from "../../lib/api-security";
import type { Catalog } from "../../lib/types";
import { CatalogValidationError, contactKeys, validateCatalog } from "./catalog-validation";
import type { CatalogReviewState } from "./catalog-operations";

// The measured well-formed maximum is 2,252,410 bytes plus a 15% margin, rounded up to 50,000.
const ADMIN_CATALOG_MAX_BODY_BYTES = 2_600_000;

export function createAdminCatalogPutHandler(dependencies: {
  getCurrentUser(): Promise<RequestIdentity | null>;
  readCatalog(): Promise<Catalog | null>;
  saveCatalog(catalog: Catalog): Promise<Catalog>;
}) {
  return async function PUT(request: Request): Promise<Response> {
    try {
      requireSecureTransport(request);
      requireAdmin(await dependencies.getCurrentUser());
      assertSameOrigin(request);
      const payload = await readBoundedJson(request, ADMIN_CATALOG_MAX_BODY_BYTES);
      const catalog = validateCatalog(payload);
      // Older writers omit contacts. Only an explicit blank means clear.
      const supplied = (payload as Catalog).settings;
      const omitted = contactKeys.filter(key => !Object.hasOwn(supplied, key));
      if (catalog.revision && omitted.length) {
        const current = await dependencies.readCatalog();
        if (current?.revision !== catalog.revision)
          throw new ApiError("This menu was changed in another tab. Reload the latest version before saving.", 409);
        for (const key of omitted) {
          const value = current.settings[key];
          if (value) catalog.settings[key] = value;
        }
      }
      // The normal revision-checked write still rejects a concurrent change after the read.
      return jsonResponse(await dependencies.saveCatalog(catalog));
    } catch (error) {
      if (error instanceof CatalogValidationError)
        return routeError(new ApiError(error.message, 400));
      return routeError(error, "catalog");
    }
  };
}

export function createAdminCatalogReviewPostHandler(dependencies: {
  getCurrentUser(): Promise<RequestIdentity | null>;
  reviewCatalogPrices(expectedRevision: unknown, actor: string): Promise<CatalogReviewState>;
}) {
  return async function POST(request: Request): Promise<Response> {
    try {
      requireSecureTransport(request);
      const admin = await dependencies.getCurrentUser();
      requireAdmin(admin);
      assertSameOrigin(request);

      const body = await readBoundedJson(request, 2_000);
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).length !== 1 ||
        !Object.hasOwn(body, "expectedRevision")
      )
        throw new ApiError("The review request is invalid.", 400);

      const expectedRevision = (body as { expectedRevision: unknown }).expectedRevision;
      return jsonResponse(await dependencies.reviewCatalogPrices(expectedRevision, admin!.name));
    } catch (error) {
      return routeError(error, "catalog");
    }
  };
}
