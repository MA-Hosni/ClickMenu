import type { Word } from "@/features/admin/i18n/administration"
import { customerText } from "@/features/admin/i18n/customers"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { correctionValid } from "@/features/admin/club/birthday-window"
import { occasionText } from "@/features/admin/i18n/occasions"
import { useDisplay } from "../Customers"
import type { View } from "../view"
import { PendingValue } from "../../layout/PendingValue"
import { Review } from "./Review"
import { local } from "./Calendar"
import s from "./occasions.module.css"
export function annualSummary(view: View, w: ReturnType<typeof useDisplay>["w"], l: ReturnType<typeof useDisplay>["l"]) {
  const detail = view.data.detail
  const issued =
    detail?.annual
      .map((a) =>
        [
          a.year,
          w("granted"),
          a.labels?.[l] || w(a.kind as Word),
          a.state === "available"
            ? customerText(l)("available")
            : w(a.state as Word),
        ].join(" · ")
      )
      .join(" / ") ?? ""
  return issued
}

export function Correction({ view }: { view?: View }) {
  const data = view?.data
  const { l, w } = useDisplay(data)
  const t = occasionText(l)
  const old = data?.people[0].birthday
  const [draft, set] = useState<string>()
  const [reason, explain] = useState("")
  // A confirmed discard can re-read the same member without leaving this form.
  if (!view && (draft !== undefined || reason)) {
    set(undefined)
    explain("")
  }
  const birthday = draft ?? old ?? ""
  const valid = !!(data && old && correctionValid(birthday, reason, old, data.config.today))
  return (
    <div className={s.panel}>
      <h3>
        {w("correct")} · <bdi>{data?.people[0].full_name ?? <PendingValue />}</bdi>
      </h3>
      <p>
        {t("before")} · <bdi>{old ? local(old, l) : <PendingValue />}</bdi>
      </p>
      <label>
        {w("birthday")}
        <input
          type="date"
          name="birthday"
          disabled={!view}
          required={!!view}
          max={data?.config.today}
          value={birthday}
          aria-describedby="correction-help"
          onChange={(e) => {
            set(e.target.value)
            view?.setChanged(e.target.value !== old || !!reason)
          }}
        />
      </label>
      <label>
        {w("reason")}
        <input
          name="reason"
          placeholder={view ? undefined : "…"}
          dir="auto"
          maxLength={500}
          disabled={!view}
          required={!!view}
          value={reason}
          aria-describedby="correction-help"
          onChange={(e) => {
            explain(e.target.value)
            view?.setChanged(birthday !== old || !!e.target.value)
          }}
        />
      </label>
      <p id="correction-help">{t("reason")}</p>
      <p>{t("immediate")}</p>
      <div className={s.line}>
        {view && old ? <>
        <Review
          view={view}
          disabled={!valid}
          title={t("correction")}
          confirm={w("correct")}
          body={{ action: "correct", birthday, reason }}
        >
          {valid && (
            <strong>
              <bdi>{local(old, l)}</bdi> → <bdi>{local(birthday, l)}</bdi>
            </strong>
          )}
          <p>
            {w("reason")} · <bdi>{reason}</bdi>
          </p>
          <p>{annualSummary(view, w, l)}</p>
          <p>{t("immediate")}</p>
          <p>{t("future")}</p>
        </Review>
        <Button
          variant="outline"
          onClick={() =>
            view.go({ section: "birthday", member: view.query.member })
          }
        >
          {t("cancel")}
        </Button>
        </> : <Button disabled>{w("correct")}</Button>}
      </div>
    </div>
  )
}
export function Corrections({ view }: { view: View }) {
  const { l, date, w } = useDisplay(view.data),
    list = view.data.detail?.corrections
  return list?.length ? (
    <div>
      <h3>{w("corrections")}</h3>
      <ol>
        {list.map((c) => (
          <li className={s.record} key={c.created_at + c.before}>
            <small>{date(c.created_at)}</small>
            <bdi>{local(c.before, l)}</bdi> → <bdi>{local(c.after, l)}</bdi>
            <p>
              <bdi>{c.reason}</bdi>
            </p>
          </li>
        ))}
      </ol>
    </div>
  ) : null
}
