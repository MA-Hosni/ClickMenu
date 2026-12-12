import { getCurrentUser } from "../../../auth";
import { createAdminImageUploadHandler } from "@/features/catalog/images/admin-image-upload";
import { createAdminImageAuditHandler } from "@/features/catalog/images/admin-image-audit";
import { readImageAudit, saveImage } from "@/features/catalog/images/image-store";

export const POST = createAdminImageUploadHandler({
  getCurrentUser,
  saveImage,
});

export const GET = createAdminImageAuditHandler({ getCurrentUser, readImageAudit });
