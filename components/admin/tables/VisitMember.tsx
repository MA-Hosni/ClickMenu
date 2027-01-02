import { useLayoutEffect, useRef, useState } from "react"
import { useSettlementAccess } from "./useSettlementAccess"
import { visitMemberCopy } from "../../../features/admin/i18n/visit-member"
import { useAdmin } from "../../../features/admin/AdminProvider"
import type { reviewSettlement } from "../../../features/orders/settlement"
import { Input } from "../../ui/input"
import { Button } from "../../ui/button"

type Review = NonNullable<Awaited<ReturnType<typeof reviewSettlement>>>
type Identity = Exclude<Review["membership"], false | null>
function Mask({ member }: { member: Identity }) {
  return (
    <strong>
      <bdi>{member.initials}</bdi>{" "}
      {member.suffix && <bdi dir="ltr">••• {member.suffix}</bdi>}
    </strong>
  )
}

export function VisitMember({
  review,
  busy,
  link,
  ownsReview,
  stale,
}: {
  review: Review
  busy: boolean
  ownsReview(): boolean
  link(body: string): void
  stale(): void
}) {
  const { uiLanguage } = useAdmin()
  const requestAccess = useSettlementAccess()
  const t = visitMemberCopy[uiLanguage]
  const [code, setCode] = useState<string>()
  const [preview, setPreview] = useState<Identity & { match: string }>()
  const [state, setState] = useState<"loading" | "invalid" | "failed">()
  const request = useRef(0)
  // Reset can leave this form mounted. Keep its code, but retire the lookup
  // whenever a settlement operation takes ownership or the panel unmounts.
  if (busy && state === "loading") setState(undefined)
  useLayoutEffect(
    () => () => {
      request.current++
    },
    [busy]
  )
  const {
    tableId,
    visitId,
    generation,
    expectedRevision,
    billRevision,
    membership,
  } = review
  const body = {
    tableId,
    visitId,
    generation,
    expectedRevision,
    billRevision,
    code,
  }
  function edit(value?: string) {
    request.current++
    setCode(value)
    setState(undefined)
    setPreview(undefined)
  }
  async function lookup() {
    const id = ++request.current
    const current = () => request.current === id && ownsReview()
    setState("loading")
    try {
      const response = await requestAccess("/api/admin/settlement/member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      })
      if (!current()) return
      if (response.status === 409) return stale()
      if (!response.ok)
        return setState(
          [400, 404].includes(response.status) ? "invalid" : "failed"
        )
      const result = await response.json()
      if (!current()) return
      setPreview(result)
    } catch {
      if (current()) setState("failed")
    } finally {
      // Releasing local loading does not grant permission to apply the result.
      if (request.current === id)
        setState((state) => (state === "loading" ? undefined : state))
    }
  }
  return (
    <div
      className="my-2 grid min-w-0 gap-2 border-y border-admin-muted/30 py-3"
      data-visit-member=""
    >
      {membership ? (
        <p role="status">
          {t.linked} · <Mask member={membership} />
        </p>
      ) : code === undefined ? (
        <Button
          variant="outline"
          className="min-h-11"
          disabled={busy}
          onClick={() => edit("")}
        >
          {t.add}
        </Button>
      ) : (
        <>
          {preview ? (
            <>
              <p role="status">
                <Mask member={preview} />
              </p>
              <p>{t.check}</p>
              <Button
                className="min-h-11"
                autoFocus
                disabled={busy}
                onClick={() =>
                  link(
                    JSON.stringify({
                      ...body,
                      confirmed: true,
                      match: preview.match,
                    })
                  )
                }
              >
                {t.confirm}
              </Button>
              <Button
                className="min-h-11"
                variant="outline"
                disabled={busy}
                onClick={() => edit(code)}
              >
                {t.edit}
              </Button>
            </>
          ) : (
            <>
              <label className="grid gap-1 font-medium">
                {t.code}
                <Input
                  autoFocus
                  dir="ltr"
                  className="min-h-11 text-base tracking-widest uppercase"
                  name="membership-code"
                  autoComplete="off"
                  maxLength={24}
                  spellCheck={false}
                  value={code}
                  disabled={busy}
                  onChange={(event) => edit(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      if (code && state !== "loading") void lookup()
                    }
                  }}
                />
              </label>
              {state && <p role="status">{t[state]}</p>}
              <Button
                className="min-h-11"
                disabled={busy || !code || state === "loading"}
                onClick={() => void lookup()}
              >
                {t.lookup}
              </Button>
            </>
          )}
          <Button
            className="min-h-11"
            disabled={busy}
            variant="ghost"
            onClick={() => edit()}
          >
            {t.cancel}
          </Button>
        </>
      )}
    </div>
  )
}
