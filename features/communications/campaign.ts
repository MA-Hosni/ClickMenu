import { formatTndPrice } from "../../lib/money"
import type { Language as Lang, LocalizedText } from "../../lib/types"
import { invalid } from "../admin/club/terms"

export const segments = [
  "all",
  "new",
  "tier",
  "inactive",
  "birthdays",
  "stamps",
  "spend",
  "near",
] as const
export type Draft = {
  name: string
  subject: LocalizedText
  message: LocalizedText
  alt: LocalizedText
  segment: (typeof segments)[number]
  amount: number
  artwork: string | null
  reward: string | null
}
export function parseDraft(raw: unknown, publish: boolean): Draft {
  if (!raw || typeof raw !== "object") invalid()
  const v = raw as Draft
  function clean(x: unknown, max: number, required = true, body = false) {
    if (
      typeof x !== "string" ||
      x.length > max ||
      /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(
        body ? x.replaceAll("\n", "") : x
      ) ||
      (required && !x.trim())
    )
      invalid()
    return x.trim()
  }
  function translated(value: LocalizedText, max: number, required: boolean) {
    const part = (l: Lang) =>
      clean(value?.[l] ?? "", max, required, max === 4000)
    return { en: part("en"), fr: part("fr"), ar: part("ar") }
  }
  const { segment, amount } = v
  if (
    !segments.includes(segment) ||
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    (segment === "all"
      ? amount !== 0
      : (segment !== "tier" && amount < 1) ||
        amount >
          {
            birthdays: 366,
            new: 3650,
            inactive: 3650,
            stamps: 1000,
            tier: 1000,
            spend: 1e12,
            near: 1e12,
          }[segment])
  )
    invalid()
  return {
    name: clean(v.name, 120),
    subject: translated(v.subject, 150, publish),
    message: translated(v.message, 4000, publish),
    alt: translated(v.alt, 180, publish && !!v.artwork),
    segment,
    amount,
    artwork: v.artwork == null ? null : clean(v.artwork, 64),
    reward: v.reward == null ? null : clean(v.reward, 120),
  }
}

// Round trip both sides of any offset transition. Refuse gaps and repeated minutes.
export function schedule(local: string, zone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) invalid()
  const wall = Date.parse(local + "Z")
  if (!Number.isFinite(wall)) invalid()
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const display = (n: number) => fmt.format(n).replace(" ", "T")
  const candidates = new Set<number>()
  for (const delta of [-86400000, 0, 86400000]) {
    const t = wall + delta
    const instant = wall + t - Date.parse(display(t) + "Z")
    if (display(instant) === local) candidates.add(instant)
  }
  if (candidates.size !== 1) invalid()
  return [...candidates][0]
}
export const nextState = (outcome: string, n: number) =>
  outcome === "sent"
    ? "sent"
    : (outcome === "transient" ||
          outcome === "blocked" ||
          outcome === "offline") &&
        n < 3
      ? "queued"
      : "failed"
export function clubLink(base?: string) {
  try {
    const url = new URL(base || "")
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.origin + "/club"
  } catch {}
  return ""
}
export function words(l: Lang, en: string, fr: string, ar: string) {
  return l === "ar" ? ar : l === "fr" ? fr : en
}
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
export function render(
  l: Lang,
  brand: string,
  name: string,
  subject: string,
  body: string,
  link: string,
  benefit = "",
  art?: { src: string; alt: string }
) {
  const dir = l === "ar" ? "rtl" : "ltr",
    cta = words(l, "Open my Club", "Ouvrir mon Club", "فتح عضويتي")
  const hello = words(l, "Hello", "Bonjour", "مرحبًا")
  const url = clubLink(link)
  const heading =
    brand || words(l, "Member Club", "Club membres", "نادي الأعضاء")
  return {
    subject,
    text: [
      heading,
      subject,
      hello + " " + name,
      art?.alt,
      body,
      benefit,
      url && cta + " · " + url,
    ]
      .filter(Boolean)
      .join("\n\n"),
    html: `<!doctype html><html lang="${l}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f5f2eb;color:#202e28;font:17px/1.65 Arial,Tahoma,sans-serif"><table role="presentation" width="100%"><tr><td align="center" style="padding:22px 8px">
<table role="presentation" dir="${dir}" width="100%" style="max-width:560px;background:white;border-top:5px solid #24513f;border-radius:16px;overflow-wrap:anywhere"><tr><td align="${dir === "rtl" ? "right" : "left"}" style="padding:26px;word-break:break-word">
<strong style="color:#24513f"><bdi>${esc(heading)}</bdi></strong>
<h1 style="font-size:25px;line-height:1.3">${esc(subject)}</h1>
${art ? `<img width="480" style="width:100%;height:auto;border-radius:10px" alt="${esc(art.alt)}" src="${esc(art.src)}">` : ""}
<p>${hello} <bdi>${esc(name)}</bdi></p><p>${esc(body).replaceAll("\n", "<br>")}</p>
${benefit ? `<p style="padding:18px;background:#eef4ef;border-radius:12px"><strong style="color:#24513f">${words(l,"Your reward","Votre cadeau","مكافأتك")}</strong><br>${esc(benefit).replaceAll("\n", "<br>")}</p>` : ""}
${url ? `<a style="display:inline-block;padding:12px 20px;background:#24513f;color:white;text-decoration:none;border-radius:8px" href="${esc(url)}">${cta}</a>` : ""}
<p style="font-size:14px;color:#495850;border-top:1px solid #ded9cd;padding-top:16px"><bdi>${esc(heading)}</bdi> · ${words(l, "Membership", "Adhésion", "العضوية")}</p></td></tr></table></td></tr></table></body></html>`,
  }
}

export type Offer = {
  kind: string
  value: string | null
  labels: LocalizedText & { description?: LocalizedText }
  minimum: string
  maximum: string | null
  extras: boolean
  days: number
  target: string | null
}
export function terms(
  l: Lang,
  v: Offer,
  zone: string,
  from?: number,
  until?: number,
  target?: string
) {
  const w = (en: string, fr: string, ar: string) => words(l, en, fr, ar)
  const money = (n: string) => formatTndPrice(Number(n), l)
  const date = (n: number) =>
    new Intl.DateTimeFormat(l, { dateStyle: "medium", timeZone: zone }).format(
      n
    )
  const dish = ["dish", "category", "choice"].includes(v.kind)
  const value =
    v.kind === "fixed"
      ? money(v.value!)
      : v.kind === "percent"
        ? Number(v.value) / 100 + "%"
        : v.kind === "category"
          ? w("One dish from", "Un plat de", "طبق من")
          : v.kind === "dish"
            ? w("Free dish", "Plat offert", "طبق مجاني")
            : w("Any one dish", "Un plat au choix", "طبق من اختيارك")
  return [
    v.labels?.[l],
    v.labels?.description?.[l] !== v.labels?.[l] && v.labels?.description?.[l],
    [value, target].filter(Boolean).join(" · "),
    Number(v.minimum) > 0 &&
      w("Minimum", "Minimum", "الحد الأدنى") + " " + money(v.minimum),
    v.maximum && w("Limit", "Plafond", "السقف") + " " + money(v.maximum),
    dish &&
      (v.extras
        ? w("Extras included", "Suppléments inclus", "الإضافات مشمولة")
        : w(
            "Extras charged separately",
            "Suppléments payants",
            "الإضافات بمقابل"
          )),
    from && until
      ? date(from) === date(until - 1)
        ? date(from)
        : date(from) + " – " + date(until - 1)
      : w("Validity in days", "Validité en jours", "الصلاحية بالأيام") +
        " · " +
        v.days,
  ]
    .filter(Boolean)
    .join("\n")
}
