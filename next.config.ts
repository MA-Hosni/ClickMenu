import type { NextConfig } from "next"

function securityHeaders(localPhotoPreview = false) {
  const development = process.env.NODE_ENV === "development"
  const enforceCsp = process.env.SECURITY_HEADERS_CSP_MODE === "enforce"
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' https:${localPhotoPreview ? " blob:" : ""}`,
    "font-src 'self'",
    localPhotoPreview && process.env.CLICKMENU_V2_ENABLED === "true" && process.env.REALTIME_ENABLED === "true"
      ? "connect-src 'self' wss://main.realtime.ably.net"
      : "connect-src 'self'",
    "frame-src 'none'",
    "media-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ")

  return [
    {
      key: enforceCsp ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only",
      value: csp,
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), browsing-topics=(), clipboard-read=(), clipboard-write=(self), web-share=(self)",
    },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  ]
}

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    const globalHeaders = securityHeaders()
    return [
      { source: "/:path*", headers: globalHeaders },
      { source: "/admin/:path*", headers: securityHeaders(true) },
      {
        source: "/api/images/:id",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; sandbox" }],
      },
      { source: "/track/:orderId", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      {
        source: "/api/dine-in/orders/:id/tracking",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ]
  },
}

export default nextConfig
