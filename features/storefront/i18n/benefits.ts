import type { PublicPoints } from "../../loyalty/public-program"
import type { Language } from "../../../lib/types"
import { formatMinorUnits } from "../../../lib/money"

export const benefits = {
  en: {
    headline: "Eat well. Get rewarded.",
    intro: "Free to join. Earn points on every order and unlock great rewards, for life.",
    code: "No password. We email you a code.",
    login: "Log in",
    invitation: "Join free today. Every order moves you closer to your next level.",
    off: "off eligible bills.",
    stamps: "Stamp card",
    collect: (n: number, prize: string | null) =>
      `Collect ${n} stamp${n === 1 ? "" : "s"} ${prize ? "to unlock " + prize : "to your free meal"}`,
    fixed: (v: string) => `a ${v} TND voucher`,
    percent: (v: string) => `a ${v}% discount`,
    choice: "a free dish of your choice",
    dish: (v: string) => `a free ${v}`,
    category: (v: string) => `a free dish from ${v}`,
    capped: (v: string) => `up to ${v} TND off`,
    sample: "Sample card",
    conditions: "See reward terms below",
    voucher: "TND voucher",
    qualify: "Your total qualifying spend sets your level.",
    dayOne: "Your benefits from day one",
    support: (name: string) => `Your ${name} benefits`,
    levels: "Levels",
    title: "What you get, and when",
    lead: "Your total qualifying spend sets your level. You keep your level through inactivity and higher spending targets. A payment reversal can lower it if your qualifying spend falls below the required amount.",
    free: "Free",
    join: "when you join",
    spent: "total spend",
    start: "to start",
    reactivate: (n: number) => `${n.toLocaleString("en-TN")} more ${n === 1 ? "point" : "points"} to reactivate`,
    points: "Points",
    card: "membership card",
    faq: [
      ["Is joining free?", ""],
      ["How do I earn points?", ""],
      ["Can I combine rewards?", "Choose one benefit per bill, including any level discount."],
      ["How do I use my card?", "Sign in at the table or show your membership code to staff before paying."],
    ],
    tierQuestion: "How do I move up? Can I lose a level?",
    stampQuestion: "How do stamps work?",
    prizeQuestion: "What reward do I get?",
    frozen:
      "Started cards keep their original terms. If no prize was set, the first published prize applies. A completed card is redeemable only once a reward is issued.",
    min: "Minimum eligible amount",
    cap: "Maximum saving",
    excludes: "Extras are charged separately.",
    days: "Validity in local calendar days",
    rule: (min: string, n: number) =>
      !min
        ? `Earn one stamp for any positive qualifying bill. Daily stamp limit — ${n}.`
        : `Earn one stamp per qualifying paid visit of at least ${min} TND. Daily stamp limit — ${n}.`,
  },
  fr: {
    headline: "À table. À vous les cadeaux.",
    intro:
      "L’adhésion est gratuite. Cumulez des points à chaque commande et profitez de belles récompenses, à vie.",
    code: "Sans mot de passe. Recevez un code par e-mail.",
    login: "Se connecter",
    invitation: "Inscrivez-vous gratuitement. Chaque commande vous rapproche du niveau suivant.",
    off: "de réduction sur les additions éligibles.",
    stamps: "Carte à tampons",
    collect: (n: number, prize: string | null) =>
      `Cumulez ${n} tampon${n === 1 ? "" : "s"} pour ${prize ? "obtenir " + prize : "votre repas offert"}`,
    fixed: (v: string) => `un bon de ${v} TND`,
    percent: (v: string) => `une réduction de ${v} %`,
    choice: "un plat offert au choix",
    dish: (v: string) => `ce plat offert – ${v}`,
    category: (v: string) => `un plat offert de la catégorie « ${v} »`,
    capped: (v: string) => `jusqu’à ${v} TND de réduction`,
    sample: "Carte exemple",
    conditions: "Voir les conditions ci-dessous",
    reactivate: (n: number) => `Encore ${n.toLocaleString("fr-TN")} ${n === 1 ? "point" : "points"} pour réactiver la récompense`,
    voucher: "TND en bon d’achat",
    qualify: "Vos dépenses éligibles déterminent votre niveau.",
    dayOne: "Vos avantages dès l’inscription",
    support: (name: string) => `Vos avantages au niveau ${name}`,
    levels: "Niveaux",
    title: "Vos avantages à chaque niveau",
    lead: "Vos dépenses éligibles déterminent votre niveau. Vous gardez votre niveau même en cas d’inactivité ou de hausse des seuils. L’annulation d’un paiement peut vous faire redescendre si vos dépenses passent sous le seuil requis.",
    free: "Gratuit",
    join: "à l’inscription",
    spent: "de dépenses cumulées",
    start: "au départ",
    points: "Points",
    card: "carte de membre",
    faq: [
      ["L’inscription est-elle gratuite ?", ""],
      ["Comment gagner des points ?", ""],
      [
        "Puis-je cumuler les avantages ?",
        "Un seul avantage par addition, y compris la remise de votre niveau.",
      ],
      [
        "Comment utiliser ma carte ?",
        "Connectez-vous à table ou présentez votre code de membre avant de payer.",
      ],
    ],
    tierQuestion: "Comment changer de niveau ? Puis-je redescendre ?",
    stampQuestion: "Comment obtenir des tampons ?",
    prizeQuestion: "Quelle récompense vais-je recevoir ?",
    frozen:
      "Les cartes commencées conservent leurs conditions. Si aucun cadeau n’était défini, le premier publié s’applique. Une fois la carte remplie, attendez l’émission de la récompense pour l’utiliser.",
    min: "Montant éligible minimum",
    cap: "Réduction maximale",
    excludes: "Suppléments non inclus.",
    days: "Validité en jours calendaires locaux",
    rule: (min: string, n: number) =>
      !min
        ? `Un tampon par addition admissible positive. Limite par jour — ${n}.`
        : `Un tampon par visite éligible réglée à partir de ${min} TND. Limite de tampons par jour — ${n}.`,
  },
  ar: {
    headline: "استمتع بوجبتك. واربح المكافآت.",
    intro: "انضم مجانًا. اجمع النقاط مع كل طلب واستمتع بمكافآت مميزة مدى الحياة.",
    code: "بلا كلمة مرور. نرسل لك رمزًا عبر البريد الإلكتروني.",
    login: "تسجيل الدخول",
    invitation: "انضم مجانًا اليوم. كل طلب يقرّبك من المستوى التالي.",
    off: "على الفواتير المؤهلة.",
    stamps: "بطاقة الأختام",
    collect: (n: number, prize: string | null) =>
      `اجمع ${n === 1 ? "ختمًا واحدًا" : n === 2 ? "ختمين" : n + " " + (n % 100 >= 3 && n % 100 <= 10 ? "أختام" : "ختمًا")} لتحصل على ${prize || "وجبتك المجانية"}`,
    fixed: (v: string) => `قسيمة بقيمة \u2066${v} TND\u2069`,
    percent: (v: string) => `خصم بنسبة \u2066${v}%\u2069`,
    choice: "طبق مجاني من اختيارك",
    dish: (v: string) => `طبق \u2068${v}\u2069 مجانًا`,
    category: (v: string) => `طبق مجاني من فئة \u2068${v}\u2069`,
    capped: (v: string) => `خصم يصل إلى \u2066${v} TND\u2069`,
    sample: "نموذج البطاقة",
    conditions: "اطّلع على الشروط أدناه",
    voucher: "دنانير في قسيمة",
    qualify: "يحدّد إجمالي إنفاقك المؤهل مستواك.",
    dayOne: "مزاياك من اليوم الأول",
    support: (name: string) => `مزايا مستوى \u2068${name}\u2069`,
    levels: "المستويات",
    title: "مزاياك في كل مستوى",
    lead: "تحدد نفقاتك المؤهلة مستواك. تحتفظ بمستواك حتى إذا توقفت عن الزيارة أو ارتفع الحد المطلوب. قد ينخفض مستواك إذا أدى إلغاء دفعة إلى تراجع إنفاقك المؤهل عن الحد المطلوب.",
    free: "مجانًا",
    join: "عند الانضمام",
    spent: "إجمالي الإنفاق",
    start: "للبداية",
    reactivate: (n: number) => `النقاط المتبقية لإعادة تفعيل المكافأة: ${n.toLocaleString("ar-TN")}`,
    points: "النقاط",
    card: "بطاقة عضوية",
    faq: [
      ["هل الانضمام مجاني؟", ""],
      ["كيف أجمع النقاط؟", ""],
      ["هل يمكنني الجمع بين المكافآت؟", "يمكنك اختيار ميزة واحدة لكل فاتورة، بما فيها خصم المستوى."],
      ["كيف أستخدم بطاقتي؟", "سجّل الدخول على الطاولة أو أظهر رمز العضوية للموظف قبل الدفع."],
    ],
    tierQuestion: "كيف أرتقي إلى مستوى أعلى؟ وهل يمكن أن ينخفض مستواي؟",
    stampQuestion: "كيف أجمع الأختام؟",
    prizeQuestion: "ما المكافأة التي أحصل عليها؟",
    frozen:
      "تحتفظ البطاقات التي بدأت بجمع أختامها بشروطها الأصلية. إن لم تُحدَّد المكافأة بعد، تسري أول مكافأة تُنشر. يمكنك استخدامها بعد اكتمال البطاقة وإصدار المكافأة.",
    min: "الحد الأدنى للمبلغ المؤهل",
    cap: "الحد الأقصى للخصم",
    excludes: "الإضافات غير مشمولة.",
    days: "الصلاحية بالأيام حسب التقويم المحلي",
    rule: (min: string, n: number) =>
      !min
        ? `ختم لكل فاتورة مؤهلة بمبلغ موجب. الحد اليومي — ${n}.`
        : `تحصل على ختم لكل زيارة مؤهلة تدفع فيها ${min} دينار على الأقل. الحد اليومي للأختام — ${n}.`,
  },
}

function percentNumber(value: number, l: Language) {
  return (value / 100).toLocaleString(l === "fr" ? "fr-TN" : "en-TN", { maximumFractionDigits: 2 })
}

export function formatPercent(value: number, l: Language) {
  const text = percentNumber(value, l) + (l === "fr" ? " %" : "%")
  return l === "ar" ? "\u2066" + text + "\u2069" : text
}

export function validity(days: number, l: Language) {
  if (l === "ar")
    return days === 1
      ? "صالح ليوم واحد"
      : days === 2
        ? "صالح ليومين"
        : "صالح لمدة " + days + (days % 100 >= 3 && days % 100 <= 10 ? " أيام" : " يومًا")
  return (l === "fr" ? "Valable " + days + " jour" : "Valid for " + days + " day") + (days === 1 ? "" : "s")
}

export function rewardLabel(
  l: Language,
  kind: string,
  value: number | null,
  maximum?: number | null,
  item = ""
) {
  const b = benefits[l]
  if (kind === "fixed") return formatMinorUnits(Math.min(value!, maximum || value!), l) + " " + b.voucher
  const cap = maximum ? b.capped(formatMinorUnits(maximum, l)) : ""
  if (kind === "percent")
    return b.percent(percentNumber(value!, l)) + (cap ? (l === "ar" ? "، " : ", ") + cap : "")
  if (!cap) return kind === "choice" ? b.choice : kind === "dish" ? b.dish(item) : b.category(item)
  const subject =
    kind === "choice"
      ? { en: "a dish of your choice", fr: "un plat au choix", ar: "طبق من اختيارك" }[l]
      : kind === "category"
        ? { en: "one dish from ", fr: "un plat de la catégorie ", ar: "طبق من فئة " }[l] + item
        : item
  return cap + { en: " ", fr: " sur ", ar: " على " }[l] + subject
}

export function publishedCopy(l: Language, p?: PublicPoints | null) {
  const b = benefits[l],
    welcome = p?.welcome || 0,
    rate = p?.rate
  const bonus = !welcome
    ? b.free
    : {
        en: `Free · ${welcome} ${welcome === 1 ? "point" : "points"} when you join`,
        fr: `Gratuit · ${welcome} point${welcome === 1 ? "" : "s"} à l’inscription`,
        ar: `انضم مجانًا واحصل على ${welcome} نقطة`,
      }[l]
  const earn = {
    en: `${rate} ${rate === 1 ? "point" : "points"} for every 1 TND you spend`,
    fr: `${rate} point${rate === 1 ? "" : "s"} par TND dépensé`,
    ar: `${rate} نقطة عن كل دينار تنفقه`,
  }[l]
  const guide = {
    en: "Link your card before payment. Reversals can reduce points and suspend unused rewards.",
    fr: "Associez votre carte avant de payer. Un remboursement peut réduire vos points et suspendre des récompenses.",
    ar: "اربط بطاقتك قبل الدفع. قد يؤدي إلغاء الدفعة إلى خفض النقاط وتعليق المكافآت.",
  }[l]
  const steps =
    p?.steps.map((s) => {
      const name = s.name?.[l],
        item = s.item?.[l] || name
      const prize = rewardLabel(l, s.kind, s.value, s.maximum, item)
      return {
        threshold: s.threshold,
        prize,
        details: [
          name,
          prize,
          validity(s.days, l),
          s.minimum ? b.min + " · " + formatMinorUnits(s.minimum, l) + " TND" : "",
          !s.extras && !s.value ? b.excludes : "",
        ]
          .filter(Boolean)
          .join(" · "),
      }
    }) ?? []
  const closing = welcome
    ? {
        en: `Start with ${welcome} ${welcome === 1 ? "point" : "points"}.`,
        fr: `Commencez avec ${welcome} point${welcome === 1 ? "" : "s"}.`,
        ar: `ابدأ مع ${welcome} نقطة.`,
      }[l]
    : b.headline
  return {
    ...b,
    steps,
    bonus,
    earn,
    closing,
    intro: p ? b.intro : b.qualify,
    unlock: steps
      .map((s) =>
        l === "en"
          ? s.prize + " at " + s.threshold.toLocaleString("en") + " points"
          : s.threshold + " · " + s.prize
      )
      .join(" / "),
    question: {
      en: "When do I earn rewards?",
      fr: "Quand recevoir mes récompenses ?",
      ar: "متى أحصل على المكافآت؟",
    }[l],
    answer: {
      en: "Each milestone is awarded once without spending points. Validity includes the day of issue.",
      fr: "Chaque palier est attribué une seule fois sans déduction. Le jour d’émission compte dans la validité.",
      ar: "تُمنح كل مكافأة مرة واحدة دون خصم النقاط. تُحتسب الصلاحية من يوم الإصدار.",
    }[l],
    faq: [[b.faq[0][0], bonus], ...(p ? [[b.faq[1][0], earn + ". " + guide]] : []), ...b.faq.slice(2)],
  }
}
