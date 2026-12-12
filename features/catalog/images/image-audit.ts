import type { menuImages } from "../../../db/schema";

export const IMAGE_AUDIT_LIMIT = 25;

export type ImageAudit = {
  used: number;
  limit: number;
  recent: {
    id: string;
    createdAt: number;
    status: typeof menuImages.$inferSelect.status;
  }[];
};
