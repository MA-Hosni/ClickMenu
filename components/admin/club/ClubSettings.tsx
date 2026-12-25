"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { Copy, Download, Printer, QrCode } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAdmin } from "@/features/admin/AdminProvider"
import { membershipUrl } from "@/features/admin/membership-url"
import { downloadQrSvg, qrSvg } from "@/lib/qr-svg"
import { CatalogFeedback } from "../layout/AdminPageContent"
import styles from "./club-settings.module.css"

export default function ClubSettings() {
  const { user, loading, saved, catalogUnavailable, saveUncertain, saving, conflict, dirty, t } = useAdmin()
  if (loading || !user) return null
  const copy = t.club
  const { name, publicUrl } = saved.settings
  const url = membershipUrl(publicUrl)
  const blocked = catalogUnavailable || conflict || !!saveUncertain
  return (
    <section className="mx-auto max-w-5xl">
      <h1 className="flex items-baseline gap-3 border-b border-admin-line pb-5 font-sans text-2xl font-semibold tracking-tight">
        {copy.title}
        <span className="text-base font-medium text-admin-muted">{copy.settings}</span>
      </h1>
      {dirty && <p className="mt-4 text-admin-muted">{t.unsaved}</p>}
      {blocked && <CatalogFeedback restaurant />}
      {saving && <p role="status">{t.saving}</p>}
      {!saving && !blocked && url && <MembershipQr key={url} url={url} name={name} />}
      {!saving && !saveUncertain && (!url || blocked) && (
        <div className="mt-8 max-w-lg space-y-4">
          <QrCode aria-hidden className="text-admin-accent" />
          <h2 className="font-sans text-xl font-semibold">{copy.heading}</h2>
          {!conflict && <p>{copy.missing}</p>}
          <Link
            href="./restaurant#profile-publicUrl"
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >
            {copy.edit}
          </Link>
        </div>
      )}
    </section>
  )
}

// A new destination resets feedback. A submitted clipboard write can still finish.
function MembershipQr({ url, name }: { url: string; name: string }) {
  const { t } = useAdmin()
  const copy = t.club
  const [attempt, setAttempt] = useState(0)
  const [svg, setSvg] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<"copied" | "manual" | "actionError" | null>(null)
  const invitation = useRef<HTMLElement>(null)
  const latestAction = useRef(0)

  function beginAction() {
    setFeedback(null)
    return ++latestAction.current
  }

  useEffect(() => {
    let active = true
    qrSvg(url).then(
      (value) => {
        if (active) setSvg(value)
      },
      () => {
        if (active) setSvg("")
      }
    )
    return () => {
      active = false
    }
  }, [url, attempt])

  async function print() {
    const action = beginAction()
    const card = invitation.current
    try {
      await document.fonts.ready
      if (card?.isConnected) window.print()
    } catch {
      if (action === latestAction.current) setFeedback("actionError")
    }
  }

  return (
    <div className={styles.workspace}>
      <div className="min-w-0">
        <h2 className="font-sans text-xl font-semibold tracking-tight sm:text-2xl">{copy.heading}</h2>
        <p className="mt-3 max-w-md text-base leading-relaxed text-admin-muted">{copy.intro}</p>
        <h3 className="mt-6 mb-2 font-semibold">{copy.link}</h3>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-admin-line p-2 ps-4">
          <bdi
            dir="ltr"
            id="membership-url"
            className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere] select-all"
          >
            {url}
          </bdi>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!svg}
            onClick={async () => {
              const action = beginAction()
              try {
                await navigator.clipboard.writeText(url)
                if (action === latestAction.current) setFeedback("copied")
              } catch {
                if (action === latestAction.current) setFeedback("manual")
              }
            }}
          >
            <Copy />
            {copy.copy}
          </Button>
        </div>
        <p role="status" className="min-h-8 pt-1 text-admin-accent">
          {feedback && copy[feedback]}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="unstyled"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-admin-ink px-4 font-medium text-admin-on-ink hover:bg-admin-ink-hover disabled:opacity-50"
            disabled={!svg}
            onClick={print}
          >
            <Printer size={18} />
            {copy.print}
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!svg}
            onClick={() => {
              if (!svg) return
              beginAction()
              try {
                downloadQrSvg(svg, "membership-qr.svg")
              } catch {
                setFeedback("actionError")
              }
            }}
          >
            <Download />
            {copy.download}
          </Button>
        </div>
        <p className="mt-4 text-sm text-admin-muted">{copy.domain}</p>
      </div>
      <div className={styles.preview}>
        {svg === null ? (
          <p role="status">{t.qrPreparing}</p>
        ) : !svg ? (
          <div role="alert">
            <p>{copy.failed}</p>
            <Button
              variant="outline"
              className="mt-4 min-h-11"
              onClick={() => {
                setSvg(null)
                setAttempt((n) => n + 1)
              }}
            >
              {copy.retry}
            </Button>
          </div>
        ) : (
          <article ref={invitation} className={styles.sign} aria-label={copy.heading}>
            <bdi>{name}</bdi>
            <h3>{copy.headline}</h3>
            <div
              data-club-qr
              role="img"
              aria-label={copy.heading}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <p>{copy.scan}</p>
            <bdi dir="ltr">{url}</bdi>
          </article>
        )}
      </div>
    </div>
  )
}
