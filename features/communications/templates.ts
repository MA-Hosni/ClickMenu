import type { Language } from "../../lib/types"

const copy = {
  en: {
    register: ["Confirm your membership", "Enter this code to finish joining."],
    login: ["Your sign-in code", "Enter this code to sign in to your membership."],
    welcome: ["Welcome to the Club", "Your email is verified and your membership is active. Thank you for joining us."],
    hello: "Hello", expiry: "Valid for 10 minutes from your request. Use only the latest code.",
    caution: "Never share this code. If you didn’t request it, you can ignore this email.",
  },
  fr: {
    register: ["Confirmez votre inscription", "Saisissez ce code pour terminer votre inscription."],
    login: ["Votre code de connexion", "Saisissez ce code pour accéder à votre espace membre."],
    welcome: ["Bienvenue au Club", "Votre adresse e-mail est vérifiée et votre adhésion est active. Merci de nous avoir rejoints."],
    hello: "Bonjour", expiry: "Valable 10 minutes à partir de votre demande. Utilisez uniquement le dernier code reçu.",
    caution: "Ne partagez jamais ce code. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.",
  },
  ar: {
    register: ["تأكيد العضوية", "أدخل هذا الرمز لإتمام التسجيل."],
    login: ["رمز تسجيل الدخول", "أدخل هذا الرمز لتسجيل الدخول إلى حساب عضويتك."],
    welcome: ["أهلًا بك في النادي", "تم تأكيد بريدك الإلكتروني وتفعيل عضويتك. شكرًا لانضمامك إلينا."],
    hello: "مرحبًا", expiry: "الرمز صالح لمدة 10 دقائق من وقت الطلب. استخدم أحدث رمز فقط.",
    caution: "لا تشارك هذا الرمز مع أحد. إذا لم تطلبه، يمكنك تجاهل هذه الرسالة.",
  },
}

const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")

export type Letter = { subject: string; html: string; text: string }

export function template(purpose: "register" | "login" | "welcome", language: Language, brand: string, name = "", link="") {
  const words = copy[language]
  const [subject, reason] = words[purpose]
  const welcome = purpose === "welcome"
  const greeting = welcome ? words.hello + " " + name : ""
  const dir = language === "ar" ? "rtl" : "ltr"
  const heading = `<!doctype html><html lang="${language}" dir="${dir}"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f5f2eb;color:#202e28;font:17px/1.65 Arial,Tahoma,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" dir="${dir}" style="max-width:520px;background:#fff;border-radius:18px;overflow-wrap:anywhere">
<tr><td align="${dir === "rtl" ? "right" : "left"}" style="padding:36px 26px;word-break:break-word">
<div style="font-size:18px;color:#24513f;font-weight:bold;border-bottom:1px solid #ded9cd;padding-bottom:20px">${escape(brand)}</div>
<h1 style="font-size:27px;line-height:1.35;margin:28px 0 18px">${subject}</h1>
${welcome ? "<p>" + escape(greeting) + "</p>" : ""}<p>${reason}</p>`
  return (code = ""): Letter => {
    if (!welcome && !/^[0-9]{6}$/.test(code)) throw new Error("invalid_code_format")
    const detail = welcome ? "" : `<div dir="ltr" style="text-align:center;background:#eef4ef;border-radius:12px;padding:18px 0;font:bold 32px monospace;letter-spacing:5px;color:#163f32">${code}</div>
<p style="font-size:15px">${words.expiry}</p><p style="border-top:1px solid #ded9cd;padding-top:18px;font-size:14px;color:#495850">${words.caution}</p>`
    return {
      subject,
      text: [brand, subject, greeting, reason, ...(welcome ? [link] : [code, words.expiry, words.caution])].filter(Boolean).join("\n\n"),
      html: heading + detail + (welcome&&link?`<a href="${escape(link)}">${({en:"Open my Club",fr:"Ouvrir mon Club",ar:"فتح عضويتي"})[language]}</a>`:"") + "</td></tr></table></td></tr></table></body></html>",
    }
  }
}
