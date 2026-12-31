import { useState } from "react"
import { Button } from "@/components/ui/button"
import { correctionValid } from "@/features/admin/club/birthday-window"
import { occasionText } from "@/features/admin/i18n/occasions"
import { useDisplay } from "../Customers"
import type { View } from "../view"
import { Review } from "./Review"
import { local } from "./Calendar"
import s from "./occasions.module.css"
export function Correction({ view, issued }: { view: View; issued: string }) {
  const { data } = view,
    { l, w } = useDisplay(data),
    t = occasionText(l),
    old = data.people[0].birthday
  const [birthday, set] = useState(old),
    [reason, explain] = useState("")
  const valid = correctionValid(birthday, reason, old, data.config.today)
  return (
    <div className={s.panel}>
      <h3>
        {w("correct")} · <bdi>{data.people[0].full_name}</bdi>
      </h3>
      <p>
        {t("before")} · <bdi>{local(old, l)}</bdi>
      </p>
      <label>
        {w("birthday")}
        <input
          type="date"
          name="birthday"
          required
          max={data.config.today}
          value={birthday}
          aria-describedby="correction-help"
          onChange={(e) => {
            set(e.target.value)
            view.setChanged(e.target.value !== old || !!reason)
          }}
        />
      </label>
      <label>
        {w("reason")}
        <input
          name="reason"
          dir="auto"
          maxLength={500}
          required
          value={reason}
          aria-describedby="correction-help"
          onChange={(e) => {
            explain(e.target.value)
            view.setChanged(birthday !== old || !!e.target.value)
          }}
        />
      </label>
      <p id="correction-help">{t("reason")}</p>
      <p>{t("immediate")}</p>
      <div className={s.line}>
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
          <p>{issued}</p>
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
