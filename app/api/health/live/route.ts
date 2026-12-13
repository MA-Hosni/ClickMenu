// Exercise the application runtime without touching any backing service.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
