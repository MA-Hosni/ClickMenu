import type { NextConfig } from "next"

import { withSentryConfig } from "@sentry/nextjs/config"

// Only publish validated, non-secret build constants. A preview must never
// inherit monitoring or upload permissions from a production build.
const dsn = process.env.SENTRY_DSN ?? ""
const ingest = /^https:\/\/[a-f0-9]{32}@(o\d+\.ingest(?:\.(?:us|de))?\.sentry\.io)\/\d+$/.exec(dsn)
const commit = process.env.VERCEL_GIT_COMMIT_SHA ?? ""
const enabled = process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "production" &&
  !process.env.GITHUB_ACTIONS && process.env.SENTRY_ENABLED === "true" &&
  /^[a-f0-9]{40}$/.test(commit) && !!ingest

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
    [
      "connect-src 'self'",
      localPhotoPreview && process.env.CLICKMENU_V2_ENABLED === "true" && process.env.REALTIME_ENABLED === "true"
        ? "wss://main.realtime.ably.net" : "",
      enabled ? `https://${ingest[1]}` : "",
    ].filter(Boolean).join(" "),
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
  env: {
    CLICKMENU_ERROR_DSN: enabled ? dsn : "",
    CLICKMENU_ERROR_RELEASE: enabled ? commit : "",
  },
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

const upload = enabled && process.env.SENTRY_UPLOAD_SOURCEMAPS === "true" &&
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT

export default upload ? withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  buildTimeInstrumentation: false,
  telemetry: false,
  silent: true,
  routeManifestInjection: false,
  release: { name: commit, setCommits: false },
  sourcemaps: { delete: true },
}) : nextConfig
