import type { ReactNode } from "react"
import { AdminProvider } from "../../features/admin/AdminProvider"
import { realtimeConfig } from "../../features/realtime/ably"
import AdminShell from "../../components/admin/layout/AdminShell"

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminProvider>
      <AdminShell realtime={Boolean(realtimeConfig())}>
        {children}
      </AdminShell>
    </AdminProvider>
  )
}
