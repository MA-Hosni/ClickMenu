import { closedHistory } from "../../../../features/admin/operations/history"
import { staffRead } from "../staff-read"

export const GET = staffRead(closedHistory)
