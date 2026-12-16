import { useLayoutEffect, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { useAdmin } from "@/features/admin/AdminProvider"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

export default function EditorExit({ onDiscard, removesDish }: { onDiscard?: () => void; removesDish: boolean }) {
  const { dirty, saveCatalog, saveUncertain, saving, error, conflict, uiLanguage, t, editorExitRef } = useAdmin()
  const router = useRouter()
  const [target, setTarget] = useState("")
  const stay = useRef<HTMLButtonElement>(null)
  const origin = useRef<HTMLElement | null>(null)
  const active = useRef(false)
  const [attempted, setAttempted] = useState(false)
  useLayoutEffect(() => {
    active.current = true
    if (dirty || saveUncertain)
      editorExitRef.current = (href) => {
        origin.current = document.activeElement as HTMLElement
        setAttempted(false)
        setTarget(href)
      }
    return () => {
      active.current = false
      editorExitRef.current = null
    }
  }, [dirty, saveUncertain, editorExitRef])
  function leave() {
    setTarget("")
    router.push(target)
  }
  async function publish() {
    setAttempted(true)
    if ((await saveCatalog()) && active.current) leave()
  }
  return (
    <Dialog
      open={!!target}
      onOpenChange={(open) => {
        if (!open && !saving) setTarget("")
      }}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={stay}
        finalFocus={origin}
        lang={uiLanguage}
        dir={uiLanguage === "ar" ? "rtl" : "ltr"}
        className="bg-admin-surface text-admin-ink sm:max-w-md"
      >
        <DialogTitle className="font-sans">{t.shell.leave}</DialogTitle>
        <DialogDescription className="text-admin-muted">{removesDish ? t.shell.newHelp : t.shell.help}</DialogDescription>
        {(saveUncertain || ((attempted || conflict) && error)) && (
          <p role="alert" className="text-admin-error">
            {saveUncertain ? t.settings.uncertainCatalog : error}
          </p>
        )}
        <div className="grid gap-2 [&>button]:min-h-11 [&>button]:h-auto [&>button]:whitespace-normal">
          <Button ref={stay} variant="outline" disabled={saving} onClick={() => setTarget("")}>
            {t.shell.stay}
          </Button>
          <Button variant="outline" disabled={saving} onClick={leave}>
            {t.shell.keep}
          </Button>
          {!saveUncertain && !conflict && (
            <Button disabled={saving} onClick={publish}>
              {saving ? t.saving : t.shell.publish}
            </Button>
          )}
          {!saveUncertain && onDiscard && (
            <Button
              variant="unstyled"
              className="text-admin-error"
              disabled={saving}
              onClick={() => {
                onDiscard()
                leave()
              }}
            >
              {t.shell.discard}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
