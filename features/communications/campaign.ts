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
type Benefit = ReturnType<typeof rewardDetails>
type Artwork = { src: string; alt: string }

function voucher(l: Lang, benefit: Benefit | string, serif: string) {
  if (!benefit) return ""
  const facts = typeof benefit === "string" ? null : benefit
  const title =
    facts && !facts.issued
      ? words(l, "Reward preview", "Aperçu du cadeau", "معاينة المكافأة")
      : words(l, "Your reward", "Votre cadeau", "مكافأتك")
  const sub = "margin:6px 0 0;font-size:16px;line-height:1.55"
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;margin-top:24px">
<tr><td align="center" bgcolor="#213e33" style="background:#213e33;color:#fffdf5;padding:24px 6%;border-radius:12px">
<div style="font-size:${l === "ar" ? 17 : 14}px;color:#ead9ae;font-weight:bold;${l === "ar" ? "" : "letter-spacing:2px;text-transform:uppercase"}">${title}</div>
${
  facts
    ? `<p style="font: bold ${facts.dish ? 28 : 38}px/1.3 ${serif};margin:10px 0 4px"><span dir="${facts.dish ? "auto" : "ltr"}">${esc(facts.value)}</span>${facts.target ? `<br><bdi>${esc(facts.target)}</bdi>` : ""}</p>
${facts.label ? `<p style="${sub};font-weight:bold"><bdi>${esc(facts.label)}</bdi></p>` : ""}
${facts.description ? `<p style="${sub}">${esc(facts.description)}</p>` : ""}
<p style="border-top:1px solid #688073;padding-top:14px;margin:16px 0 0;font-size:16px;line-height:1.6;color:#ffedc4">${esc(facts.validity)}</p>
${facts.conditions.map(({ label, amount }) => `<div style="font-size:${l === "ar" ? 17 : 15}px;line-height:1.65">${esc(label)}${amount ? ` <span dir="ltr">${esc(amount)}</span>` : ""}</div>`).join("")}`
    : `<p style="${sub}">${esc(String(benefit)).replaceAll("\n", "<br>")}</p>`
}
</td></tr></table>`
}

export function render(
  l: Lang,
  brand: string,
  name: string,
  subject: string,
  body: string,
  link: string,
  benefit: Benefit | string = "",
  art?: Artwork
) {
  const rtl = l === "ar",
    dir = rtl ? "rtl" : "ltr"
  const w = (en: string, fr: string, ar: string) => words(l, en, fr, ar)
  const cta = w("Open my Club", "Ouvrir mon Club", "فتح عضويتي")
  const membership = w("Member Club", "Club membres", "نادي الأعضاء")
  const hello = w("Hello", "Bonjour", "مرحبًا")
  const url = clubLink(link),
    heading = brand.trim() || membership
  const teaser = benefit
    ? w(
        "Your Club reward details and conditions",
        "Les détails et conditions de votre cadeau Club",
        "تفاصيل مكافأة النادي وشروطها"
      )
    : w(
        "A note from your restaurant",
        "Un mot de votre restaurant",
        "رسالة من مطعمك"
      )
  const serif = rtl
    ? "Tahoma,Arial,sans-serif"
    : "Georgia,'Times New Roman',serif"
  const artSafe =
    art &&
    (art.src === "cid:campaign@club" ||
      /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(art.src))
  const caption = rtl ? "" : "letter-spacing:2px;text-transform:uppercase"
  const greeting = name.trim() ? hello + " " + name : hello
  return {
    subject,
    text: [
      heading,
      subject,
      greeting,
      art?.alt,
      body,
      typeof benefit === "string" ? benefit : benefit.text,
      url && cta + " · " + url,
      brand.trim() && heading + " · " + membership,
    ]
      .filter(Boolean)
      .join("\n\n"),
    html: `<!doctype html><html lang="${l}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title>
<style>@media only screen and (max-width:480px){.headline{font-size:27px!important}.letter{padding:22px 6%!important}}</style></head>
<body style="margin:0;background:#f8f7f2;color:#252b20;font:17px/1.65 Arial,Tahoma,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${teaser}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f8f7f2" style="table-layout:fixed"><tr><td align="center" style="padding:16px 6px">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table role="presentation" dir="${dir}" cellspacing="0" cellpadding="0" width="100%" bgcolor="#ffffff" style="max-width:600px;table-layout:fixed;overflow-wrap:anywhere;word-break:break-word">
<tr><td align="center" style="padding:17px 6%;border-bottom:1px solid #e2dfd3;color:#213e33">
<div style="font:bold 26px/1.35 ${serif}"><bdi>${esc(heading)}</bdi></div>
${brand.trim() ? `<div style="font-size:${rtl ? 16 : 13}px;color:#745529;margin-top:4px;${caption}">${membership}</div>` : ""}
</td></tr>
<tr><td align="center" class="letter" style="padding:32px 8%">
<h1 class="headline" style="text-wrap:balance;margin:0 0 22px;font:bold 36px/1.25 ${serif};color:#213e33">${esc(subject)}</h1>
${artSafe ? `<img width="504" style="display:block;width:100%;height:auto;margin-bottom:22px" alt="${esc(art.alt)}" src="${esc(art.src)}">` : ""}
<div align="${rtl ? "right" : "left"}" style="font-size:${rtl ? 19 : 17}px;line-height:1.7;color:#252b20">
<p style="margin:0 0 10px;font-weight:bold">${hello}${name.trim() ? " <bdi>" + esc(name) + "</bdi>" : ""}${rtl ? "،" : ","}</p>
<p style="margin:0">${esc(body).replaceAll("\n", "<br>")}</p></div>
${voucher(l, benefit, serif)}
${url ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px"><tr><td align="center" bgcolor="#3f4c2f" style="border-radius:6px;mso-padding-alt:14px 24px"><a style="display:inline-block;padding:14px 24px;color:#ffffff;font:bold 16px/1.4 Arial,Tahoma,sans-serif;text-decoration:none" href="${esc(url)}">${cta}</a></td></tr></table>` : ""}
</td></tr><tr><td align="center" style="padding:18px 6%;border-top:1px solid #e2dfd3;color:#515949;font-size:14px"><bdi>${esc(heading)}</bdi>${brand.trim() ? " · " + membership : ""}</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`,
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
export function rewardDetails(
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
  const label = v.labels?.[l]
  const description =
    v.labels?.description?.[l] !== label
      ? v.labels?.description?.[l]
      : undefined
  const conditions: { label: string; amount?: string }[] = []
  if (Number(v.minimum) > 0)
    conditions.push({
      label: w("Minimum", "Minimum", "الحد الأدنى"),
      amount: money(v.minimum),
    })
  if (v.maximum)
    conditions.push({
      label: w("Limit", "Plafond", "السقف"),
      amount: money(v.maximum),
    })
  if (dish)
    conditions.push({
      label: v.extras
        ? w("Extras included", "Suppléments inclus", "الإضافات مشمولة")
        : w(
            "Extras charged separately",
            "Suppléments payants",
            "الإضافات بمقابل"
          ),
    })
  const issued = from != null && until != null
  const validity = issued
    ? date(from) === date(until - 1)
      ? date(from)
      : date(from) + " – " + date(until - 1)
    : w("Validity in days", "Validité en jours", "الصلاحية بالأيام") +
      " · " +
      v.days
  const text = [
    label,
    description,
    [value, target].filter(Boolean).join(" · "),
    ...conditions.map(({ label, amount }) =>
      amount ? label + " " + amount : label
    ),
    validity,
  ]
    .filter(Boolean)
    .join("\n")
  return {
    label,
    description,
    value,
    target,
    conditions,
    validity,
    issued,
    text,
    dish,
  }
}
export function terms(...args: Parameters<typeof rewardDetails>) {
  return rewardDetails(...args).text
}
