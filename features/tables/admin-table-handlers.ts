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
import { toTableApiError } from "./table-operations";

type TableOperations = {
  list(): Promise<unknown[]>;
  create(label: unknown): Promise<unknown>;
  update(id: string, changes: { label?: string; isActive?: boolean }, version?: number): Promise<unknown>;
  deleteCredential(id: string, version: number): Promise<unknown>;
  rotate(id: string, rotationId: unknown, expectedVersion: unknown, activate?: boolean): Promise<unknown>;
  recover(id: string): Promise<unknown>;
};

function qrVersion(request: Request) {
  const raw = request.headers.get("x-qr-version");
  if (raw === null) throw new ApiError("Send the current QR version.", 400);
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)))
    throw new ApiError("Send a valid table request.", 400);
  return Number(raw);
}

function respondWithError(error: unknown): Response {
  return routeError(toTableApiError(error) ?? error);
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ApiError("Send a valid table request.", 400);
  return value as Record<string, unknown>;
}

export function createAdminTableCollectionHandlers(dependencies: {
  getCurrentUser: () => Promise<RequestIdentity | null>;
  tables: TableOperations;
}) {
  return {
    async GET(): Promise<Response> {
      try {
        requireAdmin(await dependencies.getCurrentUser());
        return jsonResponse({ tables: await dependencies.tables.list() });
      } catch (error) {
        return respondWithError(error);
      }
    },
    async POST(request: Request): Promise<Response> {
      try {
        requireSecureTransport(request);
        requireAdmin(await dependencies.getCurrentUser());
        assertSameOrigin(request);
        const payload = readObject(await readBoundedJson(request, 2_000));
        return jsonResponse(await dependencies.tables.create(payload.label), 201);
      } catch (error) {
        return respondWithError(error);
      }
    },
  };
}

export function createAdminTableItemHandlers(dependencies: {
  getCurrentUser: () => Promise<RequestIdentity | null>;
  tables: TableOperations;
}) {
  return {
    async DELETE(request: Request, id: string): Promise<Response> {
      try {
        requireSecureTransport(request);
        requireAdmin(await dependencies.getCurrentUser());
        assertSameOrigin(request);
        return jsonResponse(await dependencies.tables.deleteCredential(id, qrVersion(request)));
      } catch (error) {
        return respondWithError(error);
      }
    },
    async PATCH(request: Request, id: string): Promise<Response> {
      try {
        requireSecureTransport(request);
        requireAdmin(await dependencies.getCurrentUser());
        assertSameOrigin(request);
        const payload = readObject(await readBoundedJson(request, 2_000));
        if (Object.keys(payload).some((key) => key !== "label" && key !== "isActive"))
          throw new ApiError("Send a valid table request.", 400);
        const changes: { label?: string; isActive?: boolean } = {};
        if (Object.hasOwn(payload, "label"))
          changes.label = payload.label as string;
        if (Object.hasOwn(payload, "isActive")) {
          if (payload.isActive !== false) throw new ApiError("Activate by rotating the QR code.", 400);
          changes.isActive = false;
        }
        return jsonResponse(
          await dependencies.tables.update(id, changes, changes.isActive === false ? qrVersion(request) : undefined),
        );
      } catch (error) {
        return respondWithError(error);
      }
    },
    async rotate(request: Request, id: string): Promise<Response> {
      try {
        requireSecureTransport(request);
        requireAdmin(await dependencies.getCurrentUser());
        assertSameOrigin(request);
        const payload = readObject(await readBoundedJson(request, 2_000));
        if (
          Object.keys(payload).some(
            (key) => key !== "rotationId" && key !== "expectedVersion" && !(key === "activate" && payload.activate === true),
          )
        )
          throw new ApiError("Send a valid table request.", 400);
        return jsonResponse(
          await dependencies.tables.rotate(
            id,
            payload.rotationId,
            payload.expectedVersion,
            payload.activate === true,
          ),
        );
      } catch (error) {
        return respondWithError(error);
      }
    },
    async recover(id: string): Promise<Response> {
      try {
        requireAdmin(await dependencies.getCurrentUser());
        return jsonResponse(await dependencies.tables.recover(id));
      } catch (error) {
        return respondWithError(error);
      }
    },
  };
}
