import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Generate only these entry points. No file discovery, copying, .env loading
// from the application root, production API route, or database connection.
export async function generateCheckoutFixture(directory, root) {
  const entries = {
    "postcss.config.mjs": 'export { default } from "../postcss.config.mjs";',
    "fixture.css": '@import "../app/globals.css";\n@source "../components";',
    "app/layout.jsx": 'import "../fixture.css"; export { default, metadata } from "@/app/layout";',
    "proxy.js": 'export { proxy } from "@/proxy"; export const config = { matcher: ["/menu", "/t/:path*", "/track/:path*", "/admin/:path*"] };',
    "app/browser-test/discovery/page.jsx": `import RestaurantPage from "@/components/customer/restaurant/RestaurantPage"
      import { discoveryCatalog } from "@/tests/browser/discovery-catalog"
      import { cookies } from "next/headers"
      export default async function Page({searchParams}){
        const second=(await searchParams).second==="1"
        const mode=(await cookies()).get("fixture-discovery")?.value
        return <RestaurantPage menuOnly sessionCheckout initialCatalog={discoveryCatalog(mode)} tableLabel={second?"6":"5"} dineInTableToken={(second?"C":"A").repeat(43)} />
      }`,
    "app/page.jsx": 'export { default } from "@/app/page";',
    "app/menu/page.jsx": 'export { default, generateMetadata } from "@/app/menu/page";',
    "app/admin/page.jsx": `import { cookies } from "next/headers"
      import { redirect } from "next/navigation"
      import { adminEntry } from "@/features/admin/navigation"
      import AdminPage from "@/app/admin/page"
      export default async function Entry(){
        if ((await cookies()).has("fixture-operations")) redirect(adminEntry(true))
        return <AdminPage/>
      }`,
    "app/admin/DraftProbe.jsx": `"use client"
      import { useAdmin } from "@/features/admin/AdminProvider"
      export default function DraftProbe() {
        const {catalog, priceDrafts, photoDrafts, saveUncertain, dirty} = useAdmin()
        return <div hidden data-draft-probe>{JSON.stringify({
          catalog, raw: Object.fromEntries(priceDrafts), saveUncertain, dirty,
          files: Object.fromEntries([...photoDrafts].map(([id, draft]) => [id, draft.file.name]))
        })}</div>
      }`,
    "app/admin/layout.jsx": `import DraftProbe from "./DraftProbe"
      import { cookies } from "next/headers"
      import Link from "next/link"
      import Layout from "@/app/admin/layout"
      import { AdminProvider } from "@/features/admin/AdminProvider"
      import AdminShell from "@/components/admin/layout/AdminShell"
      export default async function Frame({children}){
        const operations = (await cookies()).has("fixture-operations")
        const content = <>{children}{(await cookies()).has("fixture-probe") && <DraftProbe/>}{(await cookies()).has("fixture-alias") && <Link prefetch={false} href="/admin/categories">Alias</Link>}</>
        if (!operations) return <Layout>{content}</Layout>
        return <AdminProvider operations><AdminShell sessionSync realtime={false}>{content}</AdminShell></AdminProvider>
      }`,
    "app/admin/restaurant/page.jsx": 'export { default } from "@/app/admin/restaurant/page";',
    "app/admin/tables/page.jsx": 'export { default } from "@/app/admin/tables/page";',
    "app/admin/qr/page.jsx": 'export { default } from "@/app/admin/qr/page";',
    "app/admin/login/page.jsx": 'export { default } from "@/app/admin/login/page";',
    "app/admin/menu/page.jsx": 'export { default } from "@/app/admin/menu/page";',
    "app/admin/categories/page.jsx": 'export { default } from "@/app/admin/categories/page";',
    "app/admin/orders/page.jsx": 'export { default } from "@/app/admin/orders/page";',
    "app/live/layout.jsx": `import Link from "next/link";
      import { AdminProvider } from "@/features/admin/AdminProvider";
      import AdminShell from "@/components/admin/layout/AdminShell";
      export default function Layout({children}) {
        return <AdminProvider operations><AdminShell sessionSync realtime>
          <Link href="/live/categories">Leave board</Link>
          <Link href="/live/orders">Return to board</Link>
          {children}
        </AdminShell></AdminProvider>
      }`,
    "app/live/orders/page.jsx": 'export { default } from "@/app/admin/orders/page";',
    "app/live/categories/page.jsx": 'export default function Page(){return "Outside board"}',
    "app/legacy/layout.jsx": `import { AdminProvider } from "@/features/admin/AdminProvider";
      import AdminShell from "@/components/admin/layout/AdminShell";
      export default function Layout({children}) {
        return <AdminProvider><AdminShell sessionSync={false} realtime={false}>{children}</AdminShell></AdminProvider>
      }`,
    "app/legacy/tables/page.jsx": 'export { default } from "@/app/admin/tables/page";',
    "app/staff/layout.jsx": `import Link from "next/link"; import { AdminProvider } from "@/features/admin/AdminProvider";
      import AdminShell from "@/components/admin/layout/AdminShell";
      export default function Layout({children}) {
        return <AdminProvider operations><AdminShell sessionSync realtime={false}>{children}</AdminShell>
          {["restaurant","menu"].map(section => <Link hidden prefetch={false} key={section} data-fixture={section} href={"/staff/"+section}>{section}</Link>)}
        </AdminProvider>
      }`,
    "app/staff/restaurant/page.jsx": 'export { default } from "@/app/admin/restaurant/page";',
    "app/legacy/restaurant/page.jsx": 'export { default } from "@/app/admin/restaurant/page";',
    "app/staff/tables/page.jsx": 'export { default } from "@/app/admin/tables/page";',
    "app/staff/history/page.jsx": 'export { default } from "@/app/admin/history/page";',
    "app/admin/history/page.jsx": 'export { default } from "@/app/admin/history/page";',
    "app/legacy/history/page.jsx": 'export { default } from "@/app/admin/history/page";',
    "app/staff/orders/page.jsx": 'export { default } from "@/app/admin/orders/page";',
    "app/staff/menu/page.jsx": 'export { default } from "@/app/admin/menu/page";',
    "app/staff/categories/page.jsx": 'export { default } from "@/app/admin/categories/page";',
    "app/browser-test/checkout/[token]/page.jsx": 'export { default } from "@/tests/browser/checkout-page";',
    "app/browser-test/health/route.js": 'export { GET } from "@/tests/browser/health-route";',
    "app/t/[token]/page.jsx": 'export { default } from "@/app/t/[token]/page";',
    "app/track/[orderId]/page.jsx": 'export { default } from "@/app/track/[orderId]/page";',
    "next.config.mjs": `import productionConfig from "../next.config.ts";
    export default {
      headers: productionConfig.headers,
      devIndicators: false,
      webpack(config) {
        Object.assign(config.resolve.alias, ${JSON.stringify({
          "@/features/tables/table-store$": path.join(root, "tests/browser/fixture-stores.ts"),
          "@vercel/analytics/next$": path.join(root, "tests/browser/fixture-telemetry.tsx"),
          "@vercel/speed-insights/next$": path.join(root, "tests/browser/fixture-telemetry.tsx"),
          "@/features/catalog/catalog-store$": path.join(root, "tests/browser/fixture-stores.ts"),
          "@ably/pubsub-device$": path.join(root, "tests/browser/fixture-ably.mjs"),
          "@": root,
        })});
        return config;
      }
    };`,
  };
  for (const [name, source] of Object.entries(entries)) {
    const destination = path.join(directory, name);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, source + "\n", { flag: "wx" });
  }
}
