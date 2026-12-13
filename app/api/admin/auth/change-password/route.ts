import { staffHandler } from "@/features/admin/auth/management";
import { withDelivery } from "@/app/api/staff-delivery";

export const POST = withDelivery(staffHandler("change-password"));
