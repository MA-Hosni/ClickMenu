import { useRef } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useAdminCopy } from "@/features/admin/i18n/admin-copy"

export default function RemoveFromMenu({
  title, description, disabled, reason, iconOnly, onRemove,
}: {
  title: string
  description: string
  disabled: boolean
  reason?: string
  iconOnly?: boolean
  onRemove: () => void
}) {
  const { t, language } = useAdminCopy()
  const cancel = useRef<HTMLButtonElement>(null)
  return (
    <Dialog>
      <DialogTrigger
        disabled={disabled}
        aria-label={title}
        aria-description={reason}
        title={reason}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md text-sm font-medium text-admin-error hover:bg-admin-error-bg disabled:text-admin-muted"
      >
        <Trash2 size={16} aria-hidden />
        {!iconOnly && title}
      </DialogTrigger>
      <DialogContent
        lang={language}
        dir={language === "ar" ? "rtl" : "ltr"}
        showCloseButton={false}
        initialFocus={cancel}
        className="bg-admin-surface text-admin-ink sm:max-w-md"
      >
        <DialogTitle className="font-sans">{title}</DialogTitle>
        <DialogDescription className="text-admin-muted">{description}</DialogDescription>
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose render={<Button variant="outline" ref={cancel} className="min-h-11" />}>
            {t.service.cancel}
          </DialogClose>
          <Button
            type="button"
            disabled={disabled}
            className="min-h-11 max-w-full bg-admin-error text-admin-on-error hover:bg-admin-error hover:underline"
            onClick={onRemove}
          >
            {title}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
