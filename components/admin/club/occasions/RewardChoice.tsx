import { useRef, useState } from "react"
import { useAdmin } from "@/features/admin/AdminProvider"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  kinds,
  type Kind,
  type Offer,
} from "@/features/admin/club/reward-draft"
import { occasionText } from "@/features/admin/i18n/occasions"
import { rewardLabel, validity } from "@/features/storefront/i18n/benefits"
import type { Word } from "@/features/admin/i18n/administration"
import type { View } from "../view"
import { icons } from "../rewards/Preview"
import { useRewards } from "../loyalty/Picker"
import s from "./occasions.module.css"

type Gift = NonNullable<View["data"]["lastGift"]>
export function Benefit({
  view,
  o,
  manual = false,
  detail = false,
}: {
  view: View
  o: Offer | Gift
  manual?: boolean
  detail?: boolean
}) {
  const { l, saved, money, w, t, available } = useRewards(view)
  const Icon = icons[o.kind as Kind]
  const name =
    "target_name" in o
      ? o.target_name?.[l]
      : (o.kind === "dish" ? saved.items : saved.categories).find(
          (i) => i.id === o.target
        )?.name[l]
  return (
    <span className={s.benefit}>
      <span className={s.icon}>
        <Icon aria-hidden size={21} />
      </span>
      <span>
        <strong>
          <bdi>{o.labels?.[l] || w(o.kind as Word)}</bdi>
        </strong>
        <span>
          <bdi>
            {rewardLabel(
              l,
              o.kind,
              Number(o.value),
              Number(o.maximum),
              name || w(o.kind as Word)
            )}
          </bdi>
        </span>
        {detail &&
          o.labels &&
          "description" in o.labels &&
          o.labels.description?.[l] && (
            <span>
              <bdi>{o.labels.description[l]}</bdi>
            </span>
          )}
        <small>
          {[
            Number(o.minimum)
              ? occasionText(l)("min") + " " + money(o.minimum)
              : "",
            o.value === null ? w(o.extras ? "extras" : "base") : "",
            manual && "days" in o ? validity(o.days, l) : "",
            "enabled" in o
              ? !available(o)
                ? occasionText(l)("unavailable")
                : !o.latest
                  ? t("earlier")
                  : ""
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
    </span>
  )
}
export function RewardChoice({
  view,
  value,
  choose,
  manual = false,
}: {
  view: View
  value: string
  choose: (id: string) => void
  manual?: boolean
}) {
  const { t: copy } = useAdmin()
  const trigger = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const { get, available, t, w, l } = useRewards(view),
    a = occasionText(l)
  const [open, setOpen] = useState(false),
    [q, search] = useState(""),
    [type, filter] = useState("")
  const all = view.data.offers.filter(
    (o) => o.latest && !o.id.startsWith("points:")
  )
  const selected = get(value),
    person = view.query.section === "campaigns" ? undefined : view.data.people[0]
  const visible = all.filter(
    (o) =>
      (!type || o.kind === type) &&
      [o.labels?.[l], w(o.kind as Word)]
        .join(" ")
        .toLocaleLowerCase(l)
        .includes(q.trim().toLocaleLowerCase(l))
  )
  const none = !all.some(available)
  return (
    <>
      {selected && <Benefit o={selected} view={view} manual={manual} detail />}
      {none ? (
        <p>{w("needReward")}</p>
      ) : (
        <Button
          ref={trigger}
          variant={selected ? "outline" : "default"}
          onClick={() => {
            search("")
            filter("")
            setOpen(true)
          }}
        >
          {t(selected ? "change" : "pick")}
        </Button>
      )}
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent
            closeLabel={copy.close}
            initialFocus={searchInput}
            finalFocus={trigger}
            dir={l === "ar" ? "rtl" : "ltr"}
            className="max-h-[90dvh] overflow-y-auto p-5 sm:max-w-2xl"
          >
            <DialogTitle>{t("pick")}</DialogTitle>
            <DialogDescription>
              {person ? (
                <>
                  <bdi>{person.full_name}</bdi> · <bdi>{person.code}</bdi>
                </>
              ) : (
                view.query.section === "campaigns" ? w("campaigns") : a("title")
              )}
            </DialogDescription>
            <div className={s.controls}>
              <Input
                ref={searchInput}
                aria-label={t("search")}
                placeholder={t("search")}
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label={w("filter")}
                value={type}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{w("all")}</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {w(k)}
                  </option>
                ))}
              </select>
            </div>
            <div className={s.cards}>
              {!visible.length && <p role="status">{a("match")}</p>}
              {visible.map((o) => (
                <Button
                  variant="unstyled"
                  type="button"
                  key={o.id}
                  aria-pressed={value === o.id}
                  disabled={!available(o)}
                  onClick={() => {
                    choose(o.id)
                    setOpen(false)
                  }}
                >
                  <Benefit view={view} o={o} manual={manual} />
                  {value === o.id && <Check size={18} />}
                </Button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
