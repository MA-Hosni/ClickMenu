import { Button } from "@/components/ui/button"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Input } from "@/components/ui/input"
import { club } from "@/features/storefront/i18n/club"
import type { Language } from "@/lib/types"
import type { ChallengeRequest } from "@/features/members/contracts"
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

export default function Auth({
  language,
  initial,
  close,
  restore,
}: {
  language: Language
  initial: Purpose
  close: () => void
  restore: () => Promise<boolean | undefined>
}) {
  const t = club[language]
  const [purpose, setPurpose] = useState(initial)
  const [details, setDetails] = useState({ fullName: "", email: "", birthday: "", phone: "" })
  const [challenge, setChallenge] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<Field | "code" | "invalid" | "unavailable" | null>(null)
  const [busy, setBusy] = useState(false)
  const [resend, setResend] = useState(0)
  const [sentTo, setSentTo] = useState("")
  const [retry, setRetry] = useState(0)
  const [now, setNow] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const pending = Math.max(0, Math.ceil((retry - now) / 1000))
  const cooldown = Math.max(pending, Math.ceil((resend - now) / 1000))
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
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    dialog.current?.querySelector("input")?.focus()
  }, [challenge, purpose])
  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setNow(Date.now()), 1000)
    return () => clearTimeout(timer)
  }, [cooldown, now])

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
        const result = await request("verify", { purpose, challengeId: challenge, code })
        if (result.ok) {
          if (!(await restore())) {
            setCode("")
            fail("unavailable")
          }
          return
        }
        if (result.retry) setRetry(Date.now() + result.retry * 1000)
        else {
          setCode("")
          if (result.invalid) {
            fail("invalid")
            dialog.current?.querySelector("input")?.focus()
          } else if (!(await restore())) fail("unavailable")
        }
      } else {
        for (const key of names) if ((join || key === "email") && !details[key].trim()) return fail(key)
        const result = await request(
          "challenge",
          join ? { purpose: "register", ...details, language } : { purpose: "login", email: details.email }
        )
        if (result.ok) {
          setCode("")
          setChallenge(result.data.challengeId)
          setSentTo(email)
          setResend(Date.now() + 60000)
        } else if (result.retry) setRetry(Date.now() + result.retry * 1000)
        else if (result.field && result.field in fields) fail(result.field as Field)
        else fail("unavailable")
      }
    } finally {
      setNow(Date.now())
      lock.current = false
      setBusy(false)
    }
  }

  const [local, domain] = details.email.trim().split("@")
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby="auth-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <Button variant="unstyled" className={s.close} aria-label={t.close} disabled={busy} onClick={close}>
        ×
      </Button>
      <h2 id="auth-title">{title}</h2>
      <form noValidate onSubmit={submit} aria-busy={busy}>
        {challenge ? (
          <>
            <p>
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
              <label key={key}>
                {t[key]}
                <Input
                  name={key}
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
              </label>
            ))
        )}
        <div id="club-error" role="alert">
          {error && (error === "invalid" || error === "unavailable" ? t[error] : t.errors[error])}
        </div>
        <Button variant="unstyled" type="submit" className={s.primary} disabled={busy || !!blocked}>
          {busy || blocked ? t.wait : challenge ? t.verify : t.send}
          {blocked > 0 && " · " + blocked}
        </Button>
      </form>
      <div className={s.actions}>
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
              setChallenge("")
            } else setPurpose(join ? "login" : "register")
            setError(null)
          }}
        >
          {challenge ? t.change : join ? t.login : t.join}
        </Button>
      </div>
    </dialog>
  )
}
