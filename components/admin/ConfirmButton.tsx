"use client"

import { useRef, useState, type ComponentProps } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useAdmin } from "@/features/admin/AdminProvider"

type Props = Omit<ComponentProps<typeof Button>, "onClick"> & {
  action: string
  consequence: string
  subject?: string
  revision?: number
  destructive?: boolean
  requiredConfirmation?: boolean
  onConfirm: (trigger: HTMLButtonElement) => void
}

export default function ConfirmButton({
  action, consequence, subject, revision, destructive = true, requiredConfirmation = true,
  onConfirm, ...button
}: Props) {
  const { t, uiLanguage, catalog, saved, priceDrafts, photoDrafts, user, saving } = useAdmin()
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const submitted = useRef(false)
  const [snapshot, setSnapshot] = useState<{
    catalog: typeof catalog
    saved: typeof saved
    prices: typeof priceDrafts
    photos: typeof photoDrafts
    user: typeof user
    saving: boolean
    revision?: number
    subject?: string
  } | null>(null)

  // Never apply an approval to a replacement draft or session.
  if (snapshot && (button.disabled || !requiredConfirmation || snapshot.catalog !== catalog ||
      snapshot.saved !== saved || snapshot.prices !== priceDrafts || snapshot.photos !== photoDrafts ||
      snapshot.subject !== subject || snapshot.revision !== revision || snapshot.user !== user || snapshot.saving !== saving)) setSnapshot(null)

  return (
    <>
      <Button {...button} ref={trigger} aria-haspopup={requiredConfirmation ? "dialog" : undefined}
        onClick={event => {
          if (!requiredConfirmation) return onConfirm(event.currentTarget)
          submitted.current = false
          setSnapshot({ catalog, saved, prices: priceDrafts, photos: photoDrafts, user, saving, revision, subject })
        }} />
      <Dialog open={!!snapshot} onOpenChange={open => { if (!open) setSnapshot(null) }}>
        <DialogContent showCloseButton={false} initialFocus={cancel} finalFocus={trigger}
          lang={uiLanguage} dir={uiLanguage === "ar" ? "rtl" : "ltr"}
          className="max-h-[90dvh] overflow-y-auto bg-admin-surface text-admin-ink [overflow-wrap:anywhere] sm:max-w-md">
          <DialogTitle className="font-sans text-xl tracking-normal">
            {action}{subject && <> · <bdi>{subject}</bdi></>}
          </DialogTitle>
          <DialogDescription className="text-admin-muted">{consequence}</DialogDescription>
          <div className="flex flex-wrap justify-end gap-2 [&>button]:h-auto [&>button]:min-h-11 [&>button]:whitespace-normal">
            <Button type="button" variant="outline" ref={cancel} onClick={() => setSnapshot(null)}>
              {t.service.cancel}
            </Button>
            <Button type="button" variant={destructive ? "destructive" : "default"}
              onClick={() => {
                if (!snapshot || submitted.current || !trigger.current || trigger.current.disabled) return
                submitted.current = true
                setSnapshot(null)
                onConfirm(trigger.current)
              }}>
              {action}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
