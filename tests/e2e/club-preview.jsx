"use client"

import { MemberSections, ProgramSections } from "@/components/customer/club/Benefits"
import s from "@/components/customer/club/club.module.css"
import { useLocale } from "@/lib/use-locale"

export default function Preview() {
  const [language] = useLocale("storefront")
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
          stamps: { goal: 3, terms: "Three qualifying visits" },
          birthday: { enabled: true, publicTerms: "Birthday week" },
        }}
      />
      <MemberSections
        sections={[{ kind: "stamps", title: "Progress", rows: [], stamps: { goal: 10, count: 7 } }]}
      />
    </main>
  )
}
