import { redirect } from "next/navigation";

import { adminEntry } from "@/features/admin/navigation";

export default function AdminPage() {
  redirect(adminEntry);
}
