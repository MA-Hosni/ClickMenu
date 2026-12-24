import { type NextRequest, NextResponse } from "next/server";
import { localeSurface } from "./lib/locale";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-clickmenu-locale-surface", localeSurface(request.nextUrl.pathname));
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/", "/menu", "/club", "/t/:path*", "/track/:path*", "/admin/:path*"],
};
