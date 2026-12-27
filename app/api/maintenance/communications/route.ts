import { timingSafeEqual } from "node:crypto"
import { maintenance } from "@/features/communications/worker"
export const maxDuration = 60
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const auth = Buffer.from(request.headers.get("authorization") || "")
  const expected = Buffer.from("Bearer " + secret)
  const headers = { "Cache-Control": "private, no-store" }
  if (
    !secret ||
    process.env.VERCEL_ENV === "preview" ||
    auth.length !== expected.length ||
    !timingSafeEqual(auth, expected)
  )
    return new Response(null, { status: 404, headers })
  try {
    return Response.json(await maintenance(), { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
