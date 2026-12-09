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
  update(id: string, changes: { label?: string; isActive?: boolean }): Promise<unknown>;
  deleteCredential(id: string): Promise<unknown>;
  rotate(id: string, rotationId: unknown, expectedVersion: unknown): Promise<unknown>;
  recover(id: string): Promise<unknown>;
};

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
        return jsonResponse(await dependencies.tables.deleteCredential(id));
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
        if (Object.hasOwn(payload, "isActive"))
          changes.isActive = payload.isActive as boolean;
        return jsonResponse(
          await dependencies.tables.update(id, changes),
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
            (key) => key !== "rotationId" && key !== "expectedVersion",
          )
        )
          throw new ApiError("Send a valid table request.", 400);
        return jsonResponse(
          await dependencies.tables.rotate(
            id,
            payload.rotationId,
            payload.expectedVersion,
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
