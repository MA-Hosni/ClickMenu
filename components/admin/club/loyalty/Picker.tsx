import { rewardLabel, validity } from "@/features/storefront/i18n/benefits"
import { useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { programText } from "@/features/admin/i18n/program"
import type { Word } from "@/features/admin/i18n/administration"
import type { Offer, Kind } from "@/features/admin/club/reward-draft"
import { draft } from "@/features/admin/club/reward-draft"
import { Preview, icons } from "../rewards/Preview"
import { useDisplay } from "../Customers"
import type { View } from "../view"
import s from "./program.module.css"

export function useRewards(view: View) {
  const { l, money, w, saved } = useDisplay(view.data)
  const t = programText(l)
  const get = (id: string) => view.data.offers.find((o) => o.id === id)
  const target = (o: Offer) =>
    (o.kind === "dish" ? saved.items : saved.categories).find((x) => x.id === o.target)?.name[l]
  function available(o: Offer) {
    return (
      o.enabled &&
      !o.retired &&
      (["fixed", "percent"].includes(o.kind) ||
        saved.items.some(
          (i) => i.available && (o.kind === "choice" || (o.kind === "dish" ? i.id : i.category) === o.target)
        ))
    )
  }
  function describe(id: string) {
    const o = get(id)
    if (!o) return t("later")
    return [
      o.labels?.[l],
      rewardLabel(l, o.kind, Number(o.value), Number(o.maximum), target(o) || w(o.kind as Word)),
      validity(o.days, l),
      Number(o.minimum) ? w("minimum") + " " + money(o.minimum) : "",
      o.value === null ? w(o.extras ? "extras" : "base") : "",
      !available(o) ? w("off") : !o.latest ? t("earlier") : "",
    ]
      .filter(Boolean)
      .join(" · ")
  }
  return { get, available, describe, l, money, t, saved, w }
}
export function Picker({
  view,
  value,
  choose,
  later = false,
  error,
}: {
  view: View
  value: string
  choose: (id: string) => void
  later?: boolean
  error?: string
}) {
  const { get, describe, available, l, t, saved } = useRewards(view)
  const [open, setOpen] = useState<"view" | "pick">()
  const [q, search] = useState("")
  const selected = get(value)
  const list = view.data.offers.filter(
    (o) =>
      o.enabled &&
      o.latest &&
      available(o) &&
      !o.id.startsWith("points:") &&
      describe(o.id).toLowerCase().includes(q.trim().toLowerCase())
  )
  function select(id: string) {
    choose(id)
    setOpen(undefined)
  }
  return (
    <>
      {error && (
        <small id="picker-error" role="alert" className={s.problem}>
          {error}
        </small>
      )}
      {selected && <p>{describe(value)}</p>}
      <div className={s.row}>
        <Button
          aria-invalid={!!error}
          aria-describedby={error ? "picker-error" : undefined}
          variant="outline"
          onClick={() => {
            search("")
            setOpen("pick")
          }}
        >
          {t(selected ? "change" : "pick")}
        </Button>
        {selected && (
          <Button variant="ghost" onClick={() => setOpen("view")}>
            {t("view")}
          </Button>
        )}
        {later && selected && (
          <Button variant="ghost" onClick={() => select("")}>
            {t("later")}
          </Button>
        )}
      </div>
      {open && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) setOpen(undefined)
          }}
        >
          <DialogContent
            dir={l === "ar" ? "rtl" : "ltr"}
            className="max-h-[88dvh] overflow-auto p-6 sm:max-w-lg"
          >
            <DialogTitle>{t(open)}</DialogTitle>
            <DialogDescription>{t("custom")}</DialogDescription>
            {open === "view" && selected ? (
              <Preview d={draft(selected)} l={l} menu={saved} />
            ) : (
              <>
                <Input
                  aria-label={t("search")}
                  placeholder={t("search")}
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                <Button
                  disabled={view.refreshRequired}
                  onClick={() => {
                    setOpen(undefined)
                    view.setCreating(true)
                  }}
                >
                  <Plus />
                  {t("create")}
                </Button>
                {list.length === 0 && <p>{t("empty")}</p>}
                {list.map((o) => {
                  const Icon = icons[o.kind as Kind]
                  return (
                    <Button
                      key={o.id}
                      className="justify-start py-3 text-start"
                      variant="outline"
                      onClick={() => select(o.id)}
                    >
                      <Icon />
                      {describe(o.id)}
                    </Button>
                  )
                })}
              </>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
