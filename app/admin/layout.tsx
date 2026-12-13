import type { ReactNode } from "react"
import { AdminProvider } from "../../features/admin/AdminProvider"
import AdminShell from "../../components/admin/layout/AdminShell"

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminProvider>
      <AdminShell
        sessionSync={process.env.CLICKMENU_V2_ENABLED === "true"}
        realtime={process.env.REALTIME_ENABLED === "true"}
      >
        {children}
      </AdminShell>
    </AdminProvider>
  )
}
