import type { Language } from "@/lib/types"
import { occasionText } from "@/features/admin/i18n/occasions"
import { shiftDay, birthdayRange } from "@/features/admin/club/birthday-window"
import s from "./occasions.module.css"
export function local(day: string, l: Language) {
  return new Date(day + "T00:00:00Z").toLocaleDateString(l, {
    dateStyle: "medium",
    timeZone: "UTC",
  })
}
export function Calendar({
  day,
  range,
  l,
  personal,
}: {
  day: string
  range: ReturnType<typeof birthdayRange>
  l: Language
  personal: boolean
}) {
  const t = occasionText(l)
  if (!range) return <p role="alert">{t("range")}</p>
  const { first, last, count } = range
  const inside = first <= day && day <= last
  const start =
    count > 7 && inside
      ? shiftDay(day, -3) < first
        ? first
        : shiftDay(day, 3) > last
          ? shiftDay(last, -6)
          : shiftDay(day, -3)
      : first
  const days = Array.from({ length: Math.min(7, count) }, (_, i) =>
    shiftDay(start, i)
  )
  return (
    <div className={s.calendar} aria-live="polite">
      <small>
        {personal ? "" : t("example") + " · "}
        <bdi>{local(day, l)}</bdi>
      </small>
      <strong data-range="">
        <bdi>
          {local(first, l)}
          {count > 1 ? " – " + local(last, l) : ""}
        </bdi>
      </strong>
      <div className={s.strip}>
        {first < start && <span aria-hidden>…</span>}
        {days.map((d) => (
          <span key={d} title={local(d, l)} data-birthday={d === day}>
            <small>
              {new Date(d + "T00:00:00Z").toLocaleDateString(l, {
                month: "short",
                timeZone: "UTC",
              })}
            </small>
            {Number(d.slice(-2)).toLocaleString(l)}
          </span>
        ))}
        {last > days[days.length - 1] && <span aria-hidden>…</span>}
      </div>
      <small>
        {t("count")} · {count.toLocaleString(l)}
        {!inside && personal ? " · " + t("outside") : ""}
      </small>
    </div>
  )
}
