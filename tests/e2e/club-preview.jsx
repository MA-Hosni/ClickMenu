"use client"

import { MemberSections, ProgramSections } from "@/components/customer/club/Benefits"
import s from "@/components/customer/club/club.module.css"
import { useLocale } from "@/lib/use-locale"

export default function Preview() {
  const [language] = useLocale("storefront")
  const labels = {
    en: ["Three qualifying visits", "Progress", "Complete", "Extended"],
    fr: ["Trois visites éligibles", "Progression", "Carte complète", "Grande carte"],
    ar: ["ثلاث زيارات مؤهلة", "تقدّم البطاقة", "بطاقة مكتملة", "بطاقة كبيرة"],
  }[language]
  const levels = ["ivory", "silver", "obsidian", "ivory"].map((material, i) => ({
    name: ["Member", "Silver", "Gold", "Olive Reserve"][i],
    finish: { material },
    thresholdMillimes: i * 150000,
    benefits: "Test benefit",
    description: "Sample material",
  }))
  return (
    <main className={s.club}>
      <ProgramSections
        name="Café Olive"
        language={language}
        program={{
          levels,
          stamps: { goal: 3, terms: labels[0] },
          birthday: { enabled: true, publicTerms: "Birthday week" },
        }}
      />
      <MemberSections
        language={language}
        sections={[{ kind: "stamps", title: labels[1], rows: [], stamps: { goal: 10, count: 7 } }]}
      />
      <MemberSections
        language={language}
        sections={[{ kind: "stamps", title: labels[2], rows: [], stamps: { goal: 10, count: 10 } }]}
      />
      <MemberSections
        language={language}
        sections={[{ kind: "stamps", title: labels[3], rows: [], stamps: { goal: 24, count: 12 } }]}
      />
      {[3, 5, 8, 12, 100].map((goal) => (
        <MemberSections
          key={goal}
          language={language}
          sections={[{ kind: "stamps", title: labels[1], rows: [], stamps: { goal, count: goal - 1 } }]}
        />
      ))}
    </main>
  )
}
