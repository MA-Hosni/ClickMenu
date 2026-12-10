import { getCurrentUser } from "../../../../auth";
import { cleanupImages } from "@/features/catalog/images/image-store";
import { createImageCleanupHandler } from "@/features/catalog/images/image-cleanup-handler";

export const GET = createImageCleanupHandler({ getCurrentUser, cleanup: cleanupImages });
export const POST = GET;
