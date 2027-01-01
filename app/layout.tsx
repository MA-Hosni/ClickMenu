import "./globals.css"
import { cookies, headers } from "next/headers"
import { LocaleProvider } from "@/lib/use-locale"
import { browserLanguage, localeCookies, localeDirection, parseLanguage } from "@/lib/locale"
import type { Metadata } from "next"
import { MemberReads } from "@/components/customer/club/MemberReads"
import { ThemeProvider } from "@/components/theme-provider"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { metadataOrigin } from "@/lib/metadata-origin"

export const metadata: Metadata = {
  metadataBase: metadataOrigin(process.env),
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
  const fallback = browserLanguage(requestHeaders.get("accept-language"))
  const language = initial[surface] ?? fallback
  return (
    <html
      lang={language}
      dir={localeDirection(language)}
      suppressHydrationWarning
      className="antialiased font-sans"
    >
      <body>
        <LocaleProvider initial={initial} fallback={fallback}><ThemeProvider><MemberReads>{children}</MemberReads></ThemeProvider></LocaleProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
