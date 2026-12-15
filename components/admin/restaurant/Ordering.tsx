import Link from "next/link"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { useAdmin } from "@/features/admin/AdminProvider"

export default function Ordering() {
  const { ordering, operationalReads, saved, saveUncertain, t, uiLanguage } = useAdmin()
  const copy = t.settings
  const { preference, loaded, prices, feedback, blocked, retry } = useSyncExternalStore(
    ordering.subscribe,
    ordering.snapshot,
    ordering.snapshot,
  )
  const [intent, setIntent] = useState<ReturnType<typeof ordering.intent>>()
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!operationalReads) return
    operationalReads.add(ordering.refresh)
    const timer = setTimeout(ordering.refresh, 0)
    return () => {
      clearTimeout(timer)
      operationalReads.delete(ordering.refresh)
    }
  }, [operationalReads, ordering, saved.revision, saveUncertain])

  const setup = preference?.revision === null
  const restricted = preference && !preference.deploymentEnabled
  const approval = prices && prices.revision >= saved.revision && !saveUncertain ? prices.approved : undefined
  const status = !loaded
    ? copy.waiting
    : !preference
      ? copy.unknown
      : setup
        ? copy.setup
        : restricted
          ? copy.blocked
          : !preference.effectiveEnabled
            ? copy.off
            : approval === undefined
              ? copy.noPrices
              : approval
                ? copy.on
                : copy.prices
  const action = preference?.savedEnabled
    ? restricted
      ? copy.deny
      : copy.pause
    : restricted
      ? copy.allow
      : copy.enable
  const busy = feedback === "saving" || feedback === "checking"
  const context =
    preference &&
    JSON.stringify([
      preference.revision,
      preference.savedEnabled,
      preference.deploymentEnabled,
      approval,
      prices?.revision,
    ])
  const [reviewed, setReviewed] = useState<string>()
  if (intent && (context !== reviewed || blocked)) setIntent(undefined)
  const open = !!intent && reviewed === context && !blocked && !busy
  const help = saveUncertain ? copy.awaitCatalog : approval === false ? copy.reviewHelp : t.tndReviewLoadError
  const note = restricted ? copy.restriction : approval ? copy.startHelp : help
  const commit = () => {
    if (intent && open) {
      setIntent(undefined)
      void ordering.submit(intent)
    }
  }
  return (
    <section aria-labelledby="ordering" className="border-y border-admin-line py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="ordering" className="text-sm text-admin-muted">
            {copy.orders}
          </h2>
          <p
            role="status"
            data-ordering-status
            className={
              "font-sans text-lg font-semibold " +
              (preference?.effectiveEnabled && approval ? "text-admin-accent" : "text-admin-attention-ink")
            }
          >
            {status}
          </p>
        </div>
        {preference?.revision && (
          <Button
            data-ordering-action
            ref={trigger}
            type="button"
            variant="outline"
            aria-haspopup="dialog"
            disabled={busy || blocked}
            className="min-h-11 border-admin-control font-semibold"
            onClick={() => {
              setReviewed(context)
              setIntent(ordering.intent())
            }}
          >
            {retry ? copy.retry : action}
          </Button>
        )}
      </div>
      {preference?.revision && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-admin-muted">
          <span>{preference.savedEnabled ? copy.enabled : copy.paused}</span>
          {approval && <span>{copy.approved}</span>}
        </div>
      )}
      {setup && <p>{copy.setupHelp}</p>}
      {preference?.revision && (
        <>
          {restricted && <p className="mt-2">{copy.restriction}</p>}
          {!approval && (
            <p className="mt-2">
              {help}{" "}
              {!saveUncertain && (
                <Link
                  href="/admin/menu"
                  className="inline-flex min-h-11 items-center font-semibold underline"
                >
                  {copy.review}
                </Link>
              )}
            </p>
          )}
        </>
      )}
      <div role="status" className="font-medium empty:hidden mt-2">
        {blocked
          ? copy.limited
          : feedback === "checking" && !preference
            ? copy.acknowledged
            : feedback
              ? copy[feedback]
              : null}
      </div>
      {loaded && (!preference || !prices || retry) && (
        <Button
          variant="unstyled"
          className="min-h-11 text-sm text-admin-muted underline"
          disabled={blocked || feedback === "saving"}
          onClick={() => void ordering.refresh()}
        >
          {copy.check}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) setIntent(undefined)
        }}
      >
        <DialogContent
          dir={uiLanguage === "ar" ? "rtl" : "ltr"}
          lang={uiLanguage}
          initialFocus={cancel}
          finalFocus={trigger}
          showCloseButton={false}
          className="bg-admin-surface font-sans text-admin-ink sm:max-w-md"
        >
          <DialogTitle className="font-sans text-xl">{action}</DialogTitle>
          <DialogDescription className="text-admin-ink">
            {intent?.enabled ? note : copy.stopHelp}
          </DialogDescription>
          <p>{copy.continues}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button ref={cancel} variant="outline" className="min-h-11" onClick={() => setIntent(undefined)}>
              {copy.cancel}
            </Button>
            <Button className="min-h-11 bg-admin-ink text-admin-on-ink" onClick={commit}>
              {action}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
