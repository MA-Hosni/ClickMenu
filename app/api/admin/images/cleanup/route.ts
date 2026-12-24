import { after } from "next/server";
import { background, maintainMembership } from "@/features/communications/member-mail";
import { getCurrentUser } from "../../../../auth";
import { cleanupImages } from "@/features/catalog/images/image-store";
import { createImageCleanupHandler } from "@/features/catalog/images/image-cleanup-handler";

export const POST = createImageCleanupHandler({ getCurrentUser, cleanup: cleanupImages });
export const GET = createImageCleanupHandler({
  getCurrentUser,
  cleanup: () => {
    // The cron bearer has been checked. Image storage failure must not block
    // removal of abandoned membership data or vice versa.
    after(background(maintainMembership));
    return cleanupImages();
  },
});
