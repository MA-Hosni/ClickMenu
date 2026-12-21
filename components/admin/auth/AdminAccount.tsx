"use client"
import ConfirmButton from "../ConfirmButton";
import { useState } from "react"
import { ArrowUpRight, CircleUserRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { useAdmin } from "@/features/admin/AdminProvider"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog"

export default function AdminAccount() {
  const { user, dirty, signOut, t, uiLanguage, catalog, saving, loading } = useAdmin()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function logout() {
    setBusy(true)
    const result = await signOut()
    if (result) router.replace("/admin/login")
    else {
      setBusy(false)
      setFailed(result === undefined)
    }
  }
  return (
    <Dialog>
      <DialogTrigger
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 font-medium text-admin-ink"
        aria-label={t.shell.account}
      >
        <CircleUserRound aria-hidden size={21} />
        <bdi className="hidden lg:block max-w-44 truncate">{user?.name}</bdi>
      </DialogTrigger>
      <DialogContent
        lang={uiLanguage}
        dir={uiLanguage === "ar" ? "rtl" : "ltr"}
        closeLabel={t.close}
        className="bg-admin-surface text-admin-ink sm:max-w-sm"
      >
        <DialogTitle className="font-sans pe-10">{t.shell.account}</DialogTitle>
        <DialogDescription className="text-admin-muted">
          <bdi className="block font-semibold text-admin-ink">{user?.name}</bdi>
          {t.signedInAsOwner} · <bdi>{catalog.settings.name}</bdi>
        </DialogDescription>
        <a
          href="/menu"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 min-h-11 underline"
        >
          {t.viewCustomerMenu}
          <ArrowUpRight size={16} aria-hidden />
        </a>
        {failed && <p role="alert">{t.shell.logoutFailed}</p>}
        <ConfirmButton variant="outline" className="min-h-11" disabled={busy || saving || loading} requiredConfirmation={dirty} action={t.signOut} consequence={t.confirmSignOut} onConfirm={logout}>
          {t.signOut}
        </ConfirmButton>
      </DialogContent>
    </Dialog>
  )
}
