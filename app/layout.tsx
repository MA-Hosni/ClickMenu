import "./globals.css"
import { cookies, headers } from "next/headers"
import { LocaleProvider } from "@/lib/use-locale"
import { localeCookies, localeDirection, parseLanguage } from "@/lib/locale"
import type { Metadata } from "next"
import { ThemeProvider } from "@/components/theme-provider"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { metadataOrigin } from "@/lib/metadata-origin"

export const metadata: Metadata = {
  metadataBase: metadataOrigin(process.env),
  verification: {
    other: {
      "strix-verification": "strix-verify-bfc595c3ee930d6ff6a8ad9ead2483cd",
    },
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()])
  const initial = {
    storefront: parseLanguage(cookieStore.get(localeCookies.storefront)?.value),
    admin: parseLanguage(cookieStore.get(localeCookies.admin)?.value),
  }
  const surface = requestHeaders.get("x-clickmenu-locale-surface") === "admin" ? "admin" : "storefront"
  const language = initial[surface] ?? "en"
  return (
    <html
      lang={language}
      dir={localeDirection(language)}
      suppressHydrationWarning
      className="antialiased font-sans"
    >
      <body>
        <LocaleProvider initial={initial}><ThemeProvider>{children}</ThemeProvider></LocaleProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
