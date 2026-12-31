import type { Language } from "@/lib/types"
const words = {
  title: [
    "Birthday rewards",
    "Récompenses d’anniversaire",
    "مكافآت أعياد الميلاد",
  ],
  intro: [
    "Choose a reward to give members automatically on their birthday.",
    "Choisissez un cadeau à offrir automatiquement pour chaque anniversaire.",
    "اختر هدية تلقائية لأعياد ميلاد الأعضاء.",
  ],
  setup: [
    "Set up birthday rewards",
    "Configurer les anniversaires",
    "إعداد مكافآت الميلاد",
  ],
  edit: ["Edit program", "Modifier le programme", "تعديل البرنامج"],
  on: [
    "Enable birthday rewards",
    "Activer les récompenses d’anniversaire",
    "تفعيل مكافآت الميلاد",
  ],
  personal: [
    "Personalize reward",
    "Personnaliser la récompense",
    "تخصيص المكافأة",
  ],
  disable: [
    "Disable for this member",
    "Désactiver pour ce membre",
    "تعطيل لهذا العضو",
  ],
  inherit: [
    "Follow the restaurant’s current and future settings.",
    "Suivre les réglages actuels et futurs du restaurant.",
    "اتباع إعدادات المطعم الحالية والمستقبلية.",
  ],
  disabled: [
    "No new birthday rewards for this member.",
    "Aucune nouvelle récompense d’anniversaire pour ce membre.",
    "لن يحصل هذا العضو على مكافآت ميلاد جديدة.",
  ],
  stop: [
    "Turning this off clears the default offer. Personal offers remain separate.",
    "La désactivation efface l’offre par défaut. Les offres personnalisées restent distinctes.",
    "يؤدي التعطيل إلى مسح العرض الافتراضي دون تغيير العروض الشخصية.",
  ],
  unavailable: [
    "Reward unavailable",
    "Récompense indisponible",
    "المكافأة غير متاحة",
  ],
  fixed: [
    "These dates do not repeat. Only birthdays within the range qualify.",
    "Ces dates ne se répètent pas. Seuls les anniversaires compris dans cet intervalle sont éligibles.",
    "هذه الفترة لا تتكرر وتشمل فقط أعياد الميلاد الواقعة فيها.",
  ],
  only: [
    "Birthday only",
    "Jour de l’anniversaire uniquement",
    "يوم الميلاد فقط",
  ],
  count: ["Calendar days", "Jours calendaires", "أيام تقويمية"],
  later: [
    "This window is in the future. The reward cannot be used yet.",
    "Cette période est à venir. La récompense n’est pas encore utilisable.",
    "لم تبدأ فترة الصلاحية بعد. لا يمكن استخدام المكافأة الآن.",
  ],
  range: [
    "Choose a valid range. The days before and after must total 365 or less.",
    "Choisissez une période valide. Le total des jours avant et après ne doit pas dépasser 365.",
    "اختر فترة صالحة. مجموع الأيام قبل الميلاد وبعده لا يتجاوز 365.",
  ],
  example: [
    "Example birthday",
    "Exemple d’anniversaire",
    "مثال لتاريخ الميلاد",
  ],
  validity: [
    "When can it be used?",
    "Quand l’utiliser ?",
    "متى يمكن استخدامها؟",
  ],
  review: ["Review changes", "Vérifier les modifications", "مراجعة التغييرات"],
  before: ["Current", "Actuellement", "حاليًا"],
  after: ["After publication", "Après publication", "بعد النشر"],
  future: [
    "Issued rewards keep their original terms. Changes apply to future awards.",
    "Les récompenses déjà attribuées conservent leurs conditions. Les modifications concernent les prochaines attributions.",
    "تحتفظ المكافآت الممنوحة بشروطها الأصلية. تنطبق التغييرات على المكافآت المقبلة.",
  ],
  immediate: [
    "Saving may issue an eligible reward now. Only one award per birthday year.",
    "L’enregistrement peut attribuer une récompense immédiatement. Une seule par année d’anniversaire.",
    "قد تُمنح المكافأة فور الحفظ عند الاستحقاق. مكافأة واحدة لكل سنة ميلاد.",
  ],
  correction: ["Review correction", "Vérifier la correction", "مراجعة التصحيح"],
  reason: [
    "Enter a different valid date up to today and explain the correction (500 characters maximum).",
    "Saisissez une autre date valide, au plus tard aujourd’hui, et précisez le motif (500 caractères maximum).",
    "أدخل تاريخًا مختلفًا صالحًا لا يتجاوز اليوم واذكر سبب التصحيح (500 حرف كحد أقصى).",
  ],
  reviewGift: ["Review gift", "Vérifier le cadeau", "مراجعة الهدية"],
  confirmGift: [
    "Add to wallet",
    "Ajouter au portefeuille",
    "إضافة إلى المحفظة",
  ],
  issued: [
    "Gift added to wallet",
    "Cadeau ajouté au portefeuille",
    "أُضيفت الهدية إلى المحفظة",
  ],
  separate: [
    "Continue only to issue another reward.",
    "Continuez uniquement pour offrir un autre cadeau.",
    "تابع فقط إذا أردت منح هدية أخرى.",
  ],
  email: [
    "This creates a real reward. Email is processed separately and may not arrive.",
    "Cette action attribue une vraie récompense. L’e-mail est traité séparément et peut ne pas arriver.",
    "سيتم منح مكافأة فعلية. تُعالج رسالة البريد بشكل منفصل وقد لا تصل.",
  ],
  match: [
    "No matching rewards. Try a different name or type.",
    "Aucun résultat. Essayez un autre nom ou type.",
    "لا توجد نتائج. جرّب اسمًا أو نوعًا آخر.",
  ],
  min: ["Minimum bill", "Addition minimale", "الحد الأدنى للفاتورة"],
  cancel: ["Cancel", "Annuler", "إلغاء"],
  leave: [
    "Your unsaved changes will be lost.",
    "Vos modifications non enregistrées seront perdues.",
    "ستفقد التغييرات غير المحفوظة.",
  ],
  check: [
    "Outcome unknown. Retry the original request here. After signing in again, check the latest gift before starting another.",
    "Résultat inconnu. Réessayez la demande initiale ici. Après reconnexion, vérifiez le dernier cadeau avant d’en offrir un autre.",
    "النتيجة غير معروفة. أعد المحاولة بالطلب الأصلي هنا. بعد تسجيل الدخول تحقق من آخر هدية قبل منح أخرى.",
  ],
  unconfigured: [
    "No birthday reward configured",
    "Aucun cadeau d’anniversaire configuré",
    "لم تُضبط مكافأة عيد الميلاد",
  ],
  today: [
    "Within the validity window",
    "Dans la période de validité",
    "ضمن فترة الصلاحية",
  ],
  current: ["This year", "Cette année", "هذه السنة"],
  refresh: ["Refresh status", "Actualiser le statut", "تحديث الحالة"],
  outside: [
    "Birthday outside this range",
    "Anniversaire hors période",
    "عيد الميلاد خارج الفترة",
  ],
}
export function occasionText(l: Language) {
  return (key: keyof typeof words) => words[key][{ en: 0, fr: 1, ar: 2 }[l]]
}
