import type { Language } from "../../../lib/types"
export const holiday = {
  subject: {
    en: "A holiday invitation",
    fr: "Une invitation pour les fêtes",
    ar: "دعوة بمناسبة العيد",
  },
  message: {
    en: "Celebrate with us over a festive meal. We look forward to welcoming you and your loved ones.",
    fr: "Retrouvons-nous autour d’un repas de fête. Nous avons hâte de vous accueillir avec vos proches.",
    ar: "شاركونا فرحة العيد على مائدتنا. نتطلّع إلى استقبالكم مع أحبائكم.",
  },
}
function starter(
  en: string,
  fr: string,
  ar: string,
  body: string,
  message: string,
  arabic: string
) {
  return {
    subject: { en, fr, ar },
    message: { en: body, fr: message, ar: arabic },
  }
}
export const starters = [
  starter(
    "A special offer at our table",
    "Une offre à notre table",
    "عرض خاص على مائدتنا",
    "Join us for a special meal. Ask our team about today’s offer.",
    "Venez partager un bon repas. Demandez à notre équipe l’offre du jour.",
    "شاركونا وجبة مميزة واسألوا فريقنا عن عرض اليوم."
  ),
  starter(
    "Lunch this weekend?",
    "Un déjeuner ce week-end ?",
    "ما رأيكم بغداء نهاية الأسبوع؟",
    "Bring a friend and linger over lunch with us this weekend.",
    "Ce week-end, prenez le temps de déjeuner entre amis chez nous.",
    "استمتعوا بغداء هادئ مع الأصدقاء في نهاية الأسبوع."
  ),
  starter(
    "New dishes to discover",
    "Du nouveau à la carte",
    "أطباق جديدة على قائمتنا",
    "Come taste the latest additions to our menu and tell us your favourite.",
    "Goûtez nos nouveautés et dites-nous quel plat vous préférez.",
    "تذوّقوا أطباقنا الجديدة وأخبرونا أيّها أعجبكم أكثر."
  ),
  holiday,
  starter(
    "We miss you",
    "Vous nous manquez",
    "اشتقنا إليكم",
    "It’s been a while. We’d love to see you again for your favourite dish.",
    "Cela fait longtemps ! Revenez déguster votre plat préféré chez nous.",
    "طال الغياب! يسعدنا استقبالكم من جديد لتناول طبقكم المفضل."
  ),
  starter(
    "A Club invitation",
    "Une invitation du Club",
    "دعوة من النادي",
    "Thank you for being a member. Check your Club for available rewards before your next visit.",
    "Merci de faire partie du Club. Consultez vos cadeaux disponibles avant votre prochaine visite.",
    "شكرًا لعضويتكم. اطّلعوا على المكافآت المتاحة في النادي قبل زيارتكم القادمة."
  ),
]
const labels = {
  profile: ["View customer", "Voir le client", "عرض العميل"],
  day: ["Last 24 hours", "Dernières 24 h", "آخر 24 ساعة"],
  checkFirst: [
    "A previous change was interrupted. Check the saved campaigns and results before making another change.",
    "Une modification a été interrompue. Vérifiez les campagnes et les résultats avant de continuer.",
    "انقطع تأكيد عملية سابقة. راجع الحملات المحفوظة والنتائج قبل إجراء تعديل آخر.",
  ],
  checkTest: [
    "Test outcome unknown. Check the recipient’s inbox before sending another test.",
    "Résultat du test inconnu. Vérifiez la boîte de réception avant un autre test.",
    "نتيجة الاختبار غير معروفة. تحقّق من صندوق الوارد قبل إرسال اختبار آخر.",
  ],
  checked: ["I’ve checked", "Vérification faite", "راجعت النتيجة"],
  confirmQueue: [
    "Review queue request",
    "Vérifier la mise en attente",
    "مراجعة طلب الإرسال",
  ],
  confirmSchedule: [
    "Review schedule",
    "Vérifier la programmation",
    "مراجعة الجدولة",
  ],
  savedWithoutTime: [
    "Draft saved. The time is only kept until you leave.",
    "Brouillon enregistré. L’heure sera perdue à la sortie.",
    "حُفظت المسودة. لن يُحفظ الوقت بعد المغادرة.",
  ],
  replaceImage: ["Replace image", "Remplacer l’image", "تغيير الصورة"],
  altHelp: [
    "Describe the image for readers who cannot see it.",
    "Décrivez l’image pour les personnes qui ne la voient pas.",
    "صف الصورة لمن لا يستطيع رؤيتها.",
  ],
  resumeHint: [
    "Remaining emails can be processed from their scheduled time.",
    "Les envois restants pourront reprendre à partir de l’heure prévue.",
    "يمكن متابعة معالجة الرسائل المتبقية من وقتها المحدد.",
  ],
  actions: ["Actions", "Actions", "إجراءات"],
  noMail: ["No matching emails", "Aucun e-mail trouvé", "لا توجد رسائل مطابقة"],
  example: [
    "Weekend pizza offer",
    "Offre pizza du week-end",
    "عرض البيتزا لنهاية الأسبوع",
  ],
  ready: [
    "Campaign sending available",
    "Envoi de campagnes disponible",
    "إرسال الحملات متاح",
  ],
  activity: ["Email activity", "Activité des e-mails", "نشاط البريد"],
  scope: [
    "Club notifications and campaigns only. Tests are sent separately. Acceptance does not confirm inbox delivery.",
    "Notifications et campagnes du Club uniquement. Tests séparés. L’acceptation ne garantit pas la réception.",
    "إشعارات النادي وحملاته فقط. الاختبارات منفصلة. القبول لا يضمن وصول الرسالة.",
  ],
  person: ["Customer name", "Nom du client", "اسم العميل"],
  category: ["All categories", "Toutes les catégories", "كل الفئات"],
  period: ["Any time", "Toute période", "كل الفترات"],
  attempts: ["Attempts", "Tentatives", "المحاولات"],
  updated: ["Last update", "Dernière mise à jour", "آخر تحديث"],
  cost: ["Discounts used", "Remises utilisées", "الخصومات المستخدمة"],
  content: ["Email content", "Contenu", "محتوى البريد"],
  next: ["Continue", "Continuer", "متابعة"],
  apply: ["Confirm", "Confirmer", "تأكيد"],
  replace: [
    "Replace all subjects and messages?",
    "Remplacer les objets et messages dans les trois langues ?",
    "استبدال العناوين والرسائل بكل اللغات؟",
  ],
  scratch: [
    "Write your own or choose a starter",
    "Écrivez ou choisissez un modèle",
    "اكتب رسالتك أو اختر نموذجًا",
  ],
  internal: [
    "Only your team sees this name.",
    "Nom visible uniquement par votre équipe.",
    "هذا الاسم خاص بفريقك.",
  ],
  fixedAt: [
    "Recipients are fixed when you confirm, even for a later date. Check marketing permissions first.",
    "Destinataires fixés à la confirmation, même pour un envoi différé. Vérifiez les autorisations.",
    "تُحدّد القائمة عند التأكيد حتى عند الجدولة. تحقّق من أذونات التسويق أولًا.",
  ],
  plain: ["Plain text", "Texte brut", "نص عادي"],
  badTime: [
    "Choose a future local time that occurs exactly once.",
    "Choisissez une heure locale future sans ambiguïté.",
    "اختر وقتًا محليًا مستقبليًا غير مكرر.",
  ],
  removeGift: ["Remove reward", "Retirer le cadeau", "إزالة المكافأة"],
  levelGone: ["Level unavailable", "Niveau indisponible", "المستوى غير متاح"],
  allHint: [
    "Everyone registered by confirmation.",
    "Toutes les inscriptions à la confirmation.",
    "كل المسجلين عند التأكيد.",
  ],
  newHint: [
    "Joined within the last few days.",
    "Inscrits durant la période indiquée.",
    "المسجّلون خلال المدة المحددة.",
  ],
  tierHint: [
    "Includes members who kept this level.",
    "Inclut les membres ayant conservé ce niveau.",
    "يشمل من احتفظوا بهذا المستوى.",
  ],
  inactiveHint: [
    "Joined before this period with no qualifying visit since it began.",
    "Inscrits avant cette période et sans visite admissible depuis.",
    "سجّلوا قبل المدة دون زيارة مؤهلة خلالها.",
  ],
  birthdaysHint: [
    "Count today as the first day.",
    "Aujourd’hui compte comme premier jour.",
    "اليوم هو اليوم الأول.",
  ],
  stampsHint: [
    "Exactly this many left on an eligible card.",
    "Nombre exact restant sur une carte admissible.",
    "العدد المتبقي بالضبط في بطاقة مؤهلة.",
  ],
  spendHint: [
    "Qualifying lifetime spend at or above this amount.",
    "Dépenses admissibles cumulées au moins égales à ce montant.",
    "إجمالي الإنفاق المؤهل لا يقل عن هذا المبلغ.",
  ],
  nearHint: [
    "At most this much short of the next active level.",
    "Il manque au plus ce montant pour le niveau actif suivant.",
    "ينقصهم هذا المبلغ كحد أقصى للمستوى النشط التالي.",
  ],
  saveFirst: [
    "Save a draft before publishing.",
    "Enregistrez le brouillon avant publication.",
    "احفظ المسودة قبل النشر.",
  ],
  translate: [
    "Complete each language, including the image description if used.",
    "Complétez chaque langue et décrivez l’image éventuelle.",
    "أكمل كل لغة مع وصف الصورة إن وجدت.",
  ],
  outcome: [
    "The provider may have accepted this email. Do not resend automatically.",
    "Le fournisseur a pu accepter cet e-mail. Évitez tout renvoi automatique.",
    "ربما قُبلت الرسالة. لا تُعد الإرسال تلقائيًا.",
  ],

  starter: [
    "Use holiday invitation",
    "Utiliser l’invitation de fête",
    "استخدام دعوة العيد",
  ],
  cutoff: ["Audience fixed", "Destinataires définis", "تاريخ تحديد الجمهور"],
  unavailable: [
    "Saved reward unavailable",
    "Cadeau enregistré indisponible",
    "المكافأة المحفوظة غير متاحة",
  ],
  create: ["Create campaign", "Créer une campagne", "إنشاء حملة"],
  empty: [
    "Your first campaign starts here. Save a draft before you send.",
    "Créez votre première campagne et enregistrez un brouillon avant l’envoi.",
    "أنشئ حملتك الأولى واحفظ مسودة قبل الإرسال.",
  ],
  nothing: [
    "No matching campaigns",
    "Aucune campagne correspondante",
    "لا توجد حملات مطابقة",
  ],
  search: ["Search campaigns", "Rechercher une campagne", "بحث في الحملات"],
  status: ["All statuses", "Tous les états", "كل الحالات"],
  draft: ["Draft", "Brouillon", "مسودة"],
  published: ["Published", "Publiée", "منشورة"],
  paused: ["Paused", "En pause", "متوقفة مؤقتًا"],
  canceled: ["Canceled", "Annulée", "ملغاة"],
  scheduled: ["Scheduled", "Programmée", "مجدولة"],
  complete: ["Finished", "Terminée", "انتهت"],
  eligible: [
    "Ready for processing",
    "En attente de traitement",
    "بانتظار المعالجة",
  ],
  edit: ["Edit draft", "Modifier le brouillon", "تعديل المسودة"],
  duplicate: ["Duplicate", "Dupliquer", "نسخ"],
  cancel: ["Cancel campaign", "Annuler la campagne", "إلغاء الحملة"],
  pause: ["Pause", "Suspendre", "إيقاف مؤقت"],
  resume: ["Resume", "Reprendre", "استئناف"],
  results: ["View results", "Voir les résultats", "عرض النتائج"],
  pending: ["Pending", "En attente", "قيد الانتظار"],
  processing: ["Processing", "En cours", "قيد المعالجة"],
  accepted: [
    "Accepted by provider",
    "Acceptés par le fournisseur",
    "قبله مزوّد البريد",
  ],
  failed: ["Failed", "Échecs", "فشل"],
  uncertain: ["Uncertain", "Incertain", "غير مؤكد"],
  stopped: [
    "Skipped or canceled",
    "Ignorés ou annulés",
    "تم التخطي أو الإلغاء",
  ],
  issued: ["Gifts issued", "Cadeaux attribués", "الهدايا الممنوحة"],
  redeemed: ["Redeemed", "Utilisés", "المستخدمة"],
  total: ["Frozen audience", "Destinataires retenus", "الجمهور المعتمد"],
  recent: [
    "Club mail · accepted and failed in the last 24 hours",
    "Courriels du Club · acceptés et échecs sur 24 h",
    "بريد النادي · القبول والفشل في آخر 24 ساعة",
  ],
  limited: [
    "Daily sending allowance reached. Remaining messages will wait.",
    "Limite quotidienne atteinte. Les messages restants attendront.",
    "بلغت حد الإرسال اليومي. ستنتظر الرسائل المتبقية.",
  ],
  off: [
    "Campaign delivery is disabled. You can prepare drafts.",
    "Envoi désactivé. Vous pouvez préparer vos brouillons.",
    "الإرسال معطّل. يمكنك إعداد المسودات.",
  ],
  blocked: [
    "Provider interruption. Check the sender account.",
    "Envoi interrompu. Vérifiez le compte expéditeur.",
    "الإرسال متوقف. تحقق من حساب المرسل.",
  ],
  name: ["Campaign name", "Nom de la campagne", "اسم الحملة"],
  audience: ["Audience", "Destinataires", "الجمهور"],
  all: ["All members", "Tous les membres", "كل الأعضاء"],
  new: ["New members", "Nouveaux membres", "الأعضاء الجدد"],
  inactive: ["Inactive members", "Membres inactifs", "الأعضاء غير النشطين"],
  tier: ["Earned tier", "Niveau acquis", "المستوى المكتسب"],
  birthdays: [
    "Upcoming birthdays",
    "Anniversaires à venir",
    "أعياد الميلاد القادمة",
  ],
  stamps: ["Stamps remaining", "Tampons restants", "الأختام المتبقية"],
  spend: [
    "Minimum spend (TND)",
    "Dépenses minimum (TND)",
    "الحد الأدنى للإنفاق (د.ت)",
  ],
  near: [
    "Within next tier (TND)",
    "Montant restant avant le niveau suivant (TND)",
    "المبلغ المتبقي للمستوى التالي (د.ت)",
  ],
  days: ["Days", "Jours", "الأيام"],
  subject: ["Subject", "Objet", "الموضوع"],
  message: ["Message", "Message", "الرسالة"],
  art: ["Add image", "Ajouter une image", "إضافة صورة"],
  alt: ["Image description", "Description de l’image", "وصف الصورة"],
  remove: ["Remove image", "Retirer l’image", "إزالة الصورة"],
  reward: ["Attach reward", "Joindre un cadeau", "إرفاق مكافأة"],
  none: ["No reward", "Sans cadeau", "بدون مكافأة"],
  preview: ["Preview email", "Aperçu du courriel", "معاينة البريد"],
  mobile: ["Mobile", "Mobile", "الهاتف"],
  desktop: ["Desktop", "Ordinateur", "الحاسوب"],
  estimate: ["Estimated audience", "Estimation", "الجمهور المقدّر"],
  save: ["Save draft", "Enregistrer le brouillon", "حفظ المسودة"],
  back: ["Back to campaigns", "Retour aux campagnes", "العودة إلى الحملات"],
  test: ["Send test", "Envoyer un test", "إرسال تجريبي"],
  address: ["Test email address", "Adresse de test", "بريد الاختبار"],
  now: ["Send now", "Envoyer maintenant", "إرسال الآن"],
  schedule: ["Schedule", "Programmer", "جدولة"],
  when: ["Start at", "Début", "وقت البدء"],
  review: ["Review and send", "Vérifier et envoyer", "مراجعة وإرسال"],
  timing: [
    "Confirmation fixes the audience. Send now queues the campaign. Delivery requires a running worker. Campaigns and tests share up to 25 attempts. The allowance resets 24 hours after the first slot is reserved. Delivery can take several days.",
    "La confirmation fixe la liste des destinataires. « Envoyer maintenant » met la campagne en attente. Le service d’envoi doit être actif. Les campagnes et les tests se partagent un maximum de 25 tentatives. Le quota se renouvelle 24 heures après la réservation du premier envoi. L’envoi peut prendre plusieurs jours.",
    "تُعتمد قائمة المستلمين عند التأكيد. يضيف «إرسال الآن» الحملة إلى قائمة الانتظار. يتطلّب الإرسال تشغيل خدمة البريد. تتشارك الحملات والاختبارات حدًّا أقصى يبلغ 25 محاولة. تتجدد الحصة بعد 24 ساعة من حجز أول إرسال. قد يستغرق الإرسال عدة أيام.",
  ],
  testHint: [
    "Tests use a sample name and never issue rewards.",
    "Un test utilise un nom fictif et n’attribue aucun cadeau.",
    "يستخدم الاختبار اسمًا وهميًا ولا يمنح هدايا.",
  ],
  stopHint: [
    "Messages already in progress may send. Issued gifts remain valid.",
    "Les envois en cours peuvent aboutir. Les cadeaux attribués restent valides.",
    "قد تصل الرسائل قيد الإرسال. تبقى الهدايا الممنوحة سارية.",
  ],
  invalid: [
    "Check the audience and complete all three languages before sending.",
    "Vérifiez les destinataires et complétez les trois langues avant l’envoi.",
    "راجع الجمهور وأكمل اللغات الثلاث قبل الإرسال.",
  ],
  missing: [
    "Image unavailable. The message can still be read.",
    "Image indisponible. Le message reste lisible.",
    "الصورة غير متاحة. يمكن قراءة الرسالة.",
  ],
  uploadError: [
    "Use a still JPEG, PNG or WebP up to 3 MB. Check storage if this continues.",
    "Utilisez une image JPEG, PNG ou WebP fixe de 3 Mo maximum. Vérifiez le stockage si nécessaire.",
    "استخدم صورة JPEG أو PNG أو WebP ثابتة حتى 3 ميغابايت. تحقق من التخزين.",
  ],
  unknown: [
    "Outcome unknown. Check results before any new send.",
    "Résultat incertain. Vérifiez avant tout nouvel envoi.",
    "النتيجة غير مؤكدة. تحقق قبل أي إرسال جديد.",
  ],
  refresh: ["Refresh", "Actualiser", "تحديث"],
  created: ["Created", "Créée", "تاريخ الإنشاء"],
  started: ["Processing recorded", "Traitement enregistré", "وقت المعالجة"],
  saved: ["Draft saved", "Brouillon enregistré", "تم حفظ المسودة"],
}
export type Label = keyof typeof labels
export function campaignLabel(l: Language) {
  return (k: Label) => labels[k][{ en: 0, fr: 1, ar: 2 }[l]]
}
