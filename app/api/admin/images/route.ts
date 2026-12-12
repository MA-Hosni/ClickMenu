import { getCurrentUser } from "../../../auth";
import { createAdminImageUploadHandler } from "@/features/catalog/images/admin-image-upload";
import { saveImage } from "@/features/catalog/images/image-store";

export const POST = createAdminImageUploadHandler({
  getCurrentUser,
  saveImage,
});
