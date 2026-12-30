import { Button } from "@/components/ui/button"
import { X } from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react"
import { Input } from "@/components/ui/input"
import { club } from "@/features/storefront/i18n/club"
import type { Language } from "@/lib/types"
import { useDeadline } from "./useDeadline"
import type { ChallengeRequest, ClubResponses } from "@/features/members/contracts"
import { request } from "./api"
import s from "./club.module.css"

type Purpose = ChallengeRequest["purpose"]
const fields = {
  fullName: ["text", "name"],
  email: ["email", "email"],
  phone: ["tel", "tel"],
  birthday: ["date", "bday"],
} as const
type Field = keyof typeof fields
const names = Object.keys(fields) as Field[]

export type Draft = {
  current?: ClubResponses["challenge"] & { purpose: Purpose; expires: number; details: Record<Field, string> }
  resend?: number
  sentTo?: string
  retry?: number
}

export default function Auth({
  bonus,
  language,
  initial,
  close,
  restore,
  draft,
  save,
}: {
  bonus?:string
  language: Language
  initial: Purpose
  close: () => void
  draft: Draft
  save: (draft: Draft) => void
  restore: () => Promise<boolean | undefined>
}) {
  const t = club[language]
  const [purpose, setPurpose] = useState(initial)
  const challenge = draft.current?.purpose === purpose ? draft.current : undefined
  const [details, setDetails] = useState(challenge?.details ?? { fullName: "", email: "", birthday: "", phone: "" })
  const [code, setCode] = useState("")
  const [error, setError] = useState<Field | "code" | "invalid" | "unavailable" | null>(null)
  const [busy, setBusy] = useState(false)
  const { retry = 0, resend = 0, sentTo } = draft
  const dialog = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const pending = useDeadline(retry)
  const cooldown = Math.max(pending, useDeadline(resend))
  const email = details.email.trim().toLowerCase()
  const blocked = !challenge && sentTo === email ? cooldown : pending
  const join = purpose === "register"
  const title = challenge ? t.otp : join ? t.join : t.login
  function enterCode(value: string) {
    setCode(
      value
        .replace(/[٠-٩۰-۹]/g, (n) => String(n.charCodeAt(0) & 15))
        .replace(/\D/g, "")
        .slice(0, 6)
    )
    setError(null)
  }
  // Close before DOM removal so the browser can restore the invoking link.
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    dialog.current?.querySelector("input")?.focus()
  }, [challenge, purpose])
  useEffect(() => {
    // The error can extend below a short viewport after focus has moved.
    if (error) dialog.current?.querySelector("#club-error")?.scrollIntoView({ block: "nearest" })
  }, [error])
  useEffect(() => {
    if (!challenge) return
    return () => setCode("")
  }, [challenge])

  function fail(field: NonNullable<typeof error>) {
    setError(field)
    const input = dialog.current?.querySelector<HTMLInputElement>('[name="' + field + '"]')
    input?.focus()
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    if (lock.current || blocked || (!event && cooldown)) return
    setError(null)
    lock.current = true
    setBusy(true)
    try {
      if (challenge && event) {
        if (code.length !== 6) return fail("code")
        const result = await request("verify", { purpose, challengeId: challenge.challengeId, code })
        if (result.ok) {
          if (!(await restore())) {
            setCode("")
            fail("unavailable")
          }
          return
        }
        if (result.retry) save({ ...draft, retry: Date.now() + result.retry * 1000 })
        else {
          setCode("")
          if (result.invalid) {
            fail("invalid")
            dialog.current?.querySelector("input")?.focus()
          } else if (!(await restore())) fail("unavailable")
        }
      } else {
        for (const key of names) if ((join || key === "email") && !details[key].trim()) return fail(key)
        const started = Date.now()
        const result = await request(
          "challenge",
          join ? { purpose: "register", ...details, language } : { purpose: "login", email: details.email }
        )
        if (result.ok) {
          setCode("")
          save({
            current: { ...result.data, purpose, details, expires: started + result.data.lifetimeMs },
            sentTo: email,
            resend: Date.now() + result.data.resendMs,
          })
        } else if (result.retry) save({ ...draft, retry: Date.now() + result.retry * 1000 })
        else if (result.field && result.field in fields) fail(result.field as Field)
        else fail("unavailable")
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const examples = { fullName: t.nameExample, email: "nour@example.com", phone: "+216 12 345 678", birthday: undefined }
  const [local, domain] = details.email.trim().split("@")
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby="auth-title"
      aria-describedby="auth-hint"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <Button variant="unstyled" className={s.close} aria-label={t.close} disabled={busy} onClick={close}>
        <X size={20} aria-hidden />
      </Button>
      <h2 id="auth-title">{title}</h2>
      <div className={s.dialogBody}>
        {!challenge && (
          <p id="auth-hint" className={s.hint}>{join ? [bonus,t.registerHint].filter(Boolean).join(". ") : t.loginHint}</p>
        )}
        <form noValidate onSubmit={submit} aria-busy={busy}>
          {challenge ? (
            <>
              <p id="auth-hint" className={s.hint}>
                {t.sent}{" "}
                <bdi dir="ltr">
                  {local[0]}•••@{domain}
                </bdi>
              </p>
              <label>
                {t.digits}
                <Input
                  name="code"
                  required
                  dir="ltr"
                  className={s.otp}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  aria-invalid={!!error}
                  aria-describedby="club-error"
                  readOnly={busy}
                  onPaste={(e) => {
                    e.preventDefault()
                    if (!busy) enterCode(e.clipboardData.getData("text"))
                  }}
                  onChange={(e) => enterCode(e.target.value)}
                />
              </label>
            </>
          ) : (
            names
              .filter((key) => join || key === "email")
              .map((key) => (
                <div key={key}>
                  <label htmlFor={"club-" + key}>{t[key]}</label>
                  <Input
                    id={"club-" + key}
                    name={key}
                    placeholder={examples[key]}
                    required
                    type={fields[key][0]}
                    autoComplete={fields[key][1]}
                    dir={key === "fullName" ? "auto" : "ltr"}
                    value={details[key]}
                    readOnly={busy}
                    aria-invalid={error === key}
                    aria-describedby={error === key ? "club-error" : undefined}
                    onChange={(e) => {
                      setDetails({ ...details, [key]: e.target.value })
                      setError(null)
                    }}
                  />
                  {error === key && <div id="club-error" role="alert">{t.errors[key]}</div>}
                </div>
              ))
          )}
          {(challenge || error === "unavailable") && (
            <div id="club-error" role="alert">
              {error && (error === "invalid" || error === "unavailable" ? t[error] : t.errors[error])}
            </div>
          )}
          <Button variant="unstyled" type="submit" className={s.primary} disabled={busy || !!blocked}>
            {busy || blocked ? t.wait : challenge ? t.verify : t.send}
            {blocked > 0 && " · " + blocked}
          </Button>
        </form>
        <div className={s.actions}>
          {!challenge && <span>{join ? t.memberPrompt : t.newPrompt}</span>}
          {challenge && (
            <Button variant="unstyled" disabled={busy || !!cooldown} onClick={() => submit()}>
              {t.resend}
              {cooldown > 0 && " · " + cooldown}
            </Button>
          )}
          <Button
            variant="unstyled"
            disabled={busy}
            onClick={() => {
              if (challenge) {
                setCode("")
                save({ ...draft, current: undefined })
              } else {
                if (draft.current) setDetails(draft.current.details)
                setPurpose(join ? "login" : "register")
              }
              setError(null)
            }}
          >
            {challenge ? t.change : join ? t.login : t.join}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
