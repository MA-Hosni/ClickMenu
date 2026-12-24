import { after } from "next/server"
import { clubHandler } from "@/features/members/http"

export const POST = clubHandler("challenge", after)
