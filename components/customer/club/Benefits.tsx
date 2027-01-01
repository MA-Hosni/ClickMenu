"use client"

import { Button } from "@/components/ui/button"
import { useState, type ReactNode } from "react"
import { formatTndPrice } from "@/lib/money"
import type { Language } from "@/lib/types"
import { club } from "@/features/storefront/i18n/club"
import RestaurantBrand from "../restaurant/RestaurantBrand"
import { Card, type Finish } from "./Card"
import s from "./club.module.css"

// Localized, published presentation data only. Never derive entitlements here.
type Level = {
  name: string
  finish: Finish
  thresholdMillimes: number
  benefits: string
  description: string
}
export type Program = {
  levels: Level[]
  stamps?: { goal: number; terms: string }
  birthday?: { enabled: boolean; publicTerms: string }
}

function Impressions({ goal, count }: { goal: number; count: number }) {
  // Beyond six narrow rows keep the exact text count and use a single visual meter.
  if (goal > 24) return <progress aria-hidden className="my-5 block w-full accent-primary" max={goal} value={count} />
  return (
    <div className={s.impressions} aria-hidden>
      {Array.from({ length: goal }, (_, i) => (
        <span key={i} style={{animationDelay: Math.min(i, 9)*40+"ms"}}>{i < count && <RestaurantBrand />}</span>
      ))}
    </div>
  )
}

function Progress({ count, goal, language }: { count: number; goal: number; language: Language }) {
  return (
    <>
      <bdi dir="ltr" aria-hidden>{count} / {goal}</bdi>
      <span className="sr-only">{club[language].progress(count, goal)}</span>
    </>
  )
}

function Sample({ policy, language }: { policy: NonNullable<Program["stamps"]>; language: Language }) {
  const [count, setCount] = useState(0)
  const t = club[language]
  const full = count === policy.goal
  return (
    <section className={s.section}>
      <h2>{t.demo}</h2>
      <div>
        <p>{policy.terms}</p>
        <Impressions count={count} goal={policy.goal} />
        <p role="status">
          <Progress count={count} goal={policy.goal} language={language} /> {full && t.next}
        </p>
        <Button variant="unstyled" className={s.primary} onClick={() => setCount(full ? 0 : count + 1)}>
          {full ? t.reset : t.stamp}
        </Button>
      </div>
    </section>
  )
}

export function ProgramSections({
  program,
  name,
  language,
}: {
  program: Program
  name: string
  language: Language
}) {
  const t = club[language]
  const { levels, stamps, birthday } = program
  return (
    <>
      {!!levels.length && (
        <section className={s.section}>
          <h2>{t.tiers}</h2>
          <div>
            {levels.map((level) => (
              <figure key={level.name}>
                <div className={s.depth}>
                  <Card tier={level.name} name={name} finish={level.finish} language={language} />
                </div>
                <figcaption>
                  {level.name} · {level.description}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      {stamps && <Sample key={stamps.goal} policy={stamps} language={language} />}
      {birthday?.enabled && (
        <section className={s.section}>
          <h2>{t.gift}</h2>
          <p>{birthday.publicTerms}</p>
        </section>
      )}
      {levels.length > 1 && (
        <section className={s.section}>
          <h2>{t.compare}</h2>
          <table aria-label={t.compare}>
            <thead>
              <tr>
                <th scope="col">{t.tiers}</th>
                <th scope="col">{t.threshold}</th>
                <th scope="col">{t.benefits}</th>
              </tr>
            </thead>
            <tbody>
              {levels.map((level) => (
                <tr key={level.name}>
                  <th scope="row">{level.name}</th>
                  <td>
                    <bdi>{formatTndPrice(level.thresholdMillimes, language)}</bdi>
                  </td>
                  <td>{level.benefits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}

export type MemberSection = {
  kind: "lifetime" | "tiers" | "stamps" | "rewards" | "birthday" | "rewardHistory" | "visits" | "purchases"
  title: string
  rows: { id: string; label: string; value: ReactNode }[]
  stamps?: { goal: number; count: number }
}

export function MemberSections({ sections, language }: { sections: MemberSection[]; language: Language }) {
  return sections.map(({ kind, title, rows, stamps }) =>
    rows.length || stamps ? (
      <section className={s.section} key={kind} data-progress={kind}>
        <h2>{title}</h2>
        <div>
          {stamps && (
            <>
              <Impressions {...stamps} />
              <p>
                <Progress {...stamps} language={language} />
              </p>
            </>
          )}
          <dl>
            {rows.map((row) => (
              <div key={row.id} data-metric={row.id}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    ) : null
  )
}
