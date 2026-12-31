import { useState, type ReactNode } from "react"
import { useAdmin } from "@/features/admin/AdminProvider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { occasionText } from "@/features/admin/i18n/occasions"
import { useDisplay } from "../Customers"
import type { View } from "../view"
export function Review({
  view,
  title,
  confirm,
  body,
  children,
  disabled,
}: {
  view: View
  title: string
  confirm: string
  body: Record<string, unknown>
  children: ReactNode
  disabled?: boolean
}) {
  const [open, set] = useState(false)
  const { t: copy } = useAdmin()
  const { l, tier } = useDisplay(view.data),
    p = view.data.people[0],
    t = occasionText(l)
  return (
    <>
      <Button disabled={disabled} onClick={() => set(true)}>
        {title}
      </Button>
      {open && (
        <Dialog open onOpenChange={set}>
          <DialogContent
            closeLabel={copy.close}
            className="max-h-[90dvh] overflow-auto p-6 sm:max-w-lg"
            dir={l === "ar" ? "rtl" : "ltr"}
          >
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {p ? (
                <>
                  <bdi>{p.full_name}</bdi> · <bdi>{p.code}</bdi> ·{" "}
                  <bdi>{tier(p.rank)}</bdi>
                </>
              ) : (
                t("title")
              )}
            </DialogDescription>
            <div className="grid min-w-0 gap-3 text-sm leading-relaxed wrap-anywhere">
              {children}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => set(false)}>
                {t("cancel")}
              </Button>
              <Button
                disabled={disabled}
                onClick={() => {
                  set(false)
                  view.save({ ...body, expectedDay: view.data.config.today })
                }}
              >
                {confirm}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
