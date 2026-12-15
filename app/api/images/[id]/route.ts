import { ApiError, routeError } from "../../../../lib/api-security";
import { readImage } from "@/features/catalog/images/image-store";
import { IMAGE_ID_PATTERN, imageResponse } from "@/features/catalog/images/images";
import { getCurrentUser } from "../../../auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!IMAGE_ID_PATTERN.test(id)) throw new ApiError("Photo not found.", 404);
    let image = await readImage(id);
    if (!image && await getCurrentUser()) image = await readImage(id, true);
    if (!image) throw new ApiError("Photo not found.", 404);
    return imageResponse(image.bytes, image.contentType, image.provisional);
  } catch (error) {
    return routeError(error, "image");
  }
}
