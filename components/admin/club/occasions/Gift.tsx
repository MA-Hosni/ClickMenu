import { customerText } from "@/features/admin/i18n/customers"
import { useState } from "react"
import { Gift, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { shiftDay } from "@/features/admin/club/birthday-window"
import { occasionText } from "@/features/admin/i18n/occasions"
import type { Word } from "@/features/admin/i18n/administration"
import { useDisplay } from "../Customers"
import { useRewards } from "../loyalty/Picker"
import type { View } from "../view"
import { RewardChoice, Benefit } from "./RewardChoice"
import { Review } from "./Review"
import { local } from "./Calendar"
import s from "./occasions.module.css"
export function GiftComposer({ view }: { view: View }) {
  const { data, go, query } = view,
    {
      lastGift: last,
      received,
      config,
      people: [person],
    } = data
  const { date, l, w } = useDisplay(data),
    t = occasionText(l),
    { get, available } = useRewards(view)
  const [separate, start] = useState(false),
    [value, choose] = useState("")
  const offer = get(value)
  const dates = offer && (
    <bdi>
      {local(config.today, l)} –{" "}
      {local(shiftDay(config.today, offer.days - 1), l)}
    </bdi>
  )
  const result = (gift: NonNullable<typeof last>, success: boolean) => (
    <div className={s.panel} role="status">
      <div className={s.line}>
        {success ? <CheckCircle2 /> : <Gift />}
        <strong>{success ? t("issued") : w("lastGift")}</strong>
        <span className={s.tag}>
          {gift.state === "available"
            ? customerText(l)("available")
            : w(gift.state as Word)}
        </span>
      </div>
      <Benefit o={gift} view={view} detail />
      <p>
        <bdi>{person.full_name}</bdi> ·{" "}
        <bdi>{date(gift.created_at, gift.zone ?? config.zone)}</bdi>
      </p>
      <p>
        {w("expires")} ·{" "}
        <bdi>
          {date(String(Number(gift.expires_at) - 1), gift.zone ?? config.zone)}
        </bdi>
      </p>
      <p>
        {w("giftNotice")} · {w((gift.delivery ?? "uncertain") as Word)}
      </p>
    </div>
  )
  return (
    <section className={s.layout}>
      <div className={s.stack}>
        {received && !separate && result(received, true)}
        {last && (separate || last.id !== received?.id) && result(last, false)}
        {last && !separate ? (
          <>
            <p>{t("separate")}</p>
            <div className={s.line}>
              <Button variant="outline" onClick={() => start(true)}>
                {w("separateGift")}
              </Button>
              <Button variant="ghost" onClick={() => go(query)}>
                {t("refresh")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <h3>
              {w("gift")} · <bdi>{person.full_name}</bdi>
            </h3>
            <RewardChoice
              manual
              view={view}
              value={value}
              choose={(id) => {
                choose(id)
                view.setChanged(true)
              }}
            />
            {offer && (
              <>
                <p>
                  {w("daysLabel")} · {dates}
                </p>
                <Review
                  view={view}
                  title={t("reviewGift")}
                  confirm={t("confirmGift")}
                  disabled={!offer.latest || !available(offer)}
                  body={{
                    action: "gift",
                    reward: value,
                    previousGift: last?.id,
                  }}
                >
                  <Benefit view={view} o={offer} detail manual />
                  {dates}
                  {last && (
                    <p>
                      {w("lastGift")} · <bdi>{last.labels?.[l]}</bdi> ·{" "}
                      <bdi>{date(last.created_at)}</bdi>
                      <br />
                      {t("separate")}
                    </p>
                  )}
                  <p>{t("email")}</p>
                </Review>
              </>
            )}
          </>
        )}
      </div>
      <aside className={s.aside}>
        <p>{received ? t("future") : w("giftRecovery")}</p>
        <div className={s.line}>
          {(["history", "summary", "rewards"] as const).map((section) => (
            <Button
              key={section}
              variant="outline"
              onClick={() =>
                go({
                  section,
                  member: section === "rewards" ? undefined : person.id,
                })
              }
            >
              {w(section)}
            </Button>
          ))}
        </div>
      </aside>
    </section>
  )
}
