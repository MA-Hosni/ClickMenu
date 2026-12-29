import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react"
import type { ClubProfile } from "@/features/members/contracts"
import type { Language } from "@/lib/types"
import { club } from "@/features/storefront/i18n/club"
import RestaurantBrand from "../restaurant/RestaurantBrand"
import s from "./club.module.css"

export type Finish = { material: "ivory" | "silver" | "obsidian"; color?: string; ink?: string }

type Props = {
  name: string
  language: Language
  timeZone?: string
  profile?: ClubProfile
  tier?: string
  finish?: Finish
}

export function Card({ name, language, timeZone, profile, tier, finish = { material: "ivory" } }: Props) {
  const t = club[language]
  return (
    <div
      className={s.card}
      data-material={finish.material}
      style={{ "--metal": finish.color, "--ink": finish.ink } as CSSProperties}
    >
      <svg className={s.rim} viewBox="0 0 600 380" fill="none" stroke="currentColor" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <ellipse
            key={i}
            cx={468 + i * 2}
            cy="123"
            rx={81 + i * 6}
            ry={81 + i * 5}
            transform={`rotate(${i * 2} 468 123)`}
            strokeWidth={i % 6 === 0 ? 1.5 : 0.7}
          />
        ))}
      </svg>
      <div className={s.seal}>
        <RestaurantBrand />
      </div>
      <div className={s.mark}>
        <bdi>{name}</bdi>
        <span>{profile ? t.card + " · " + (tier ?? t.member) : tier ?? t.member}</span>
      </div>
      {profile ? (
        <div className={s.owner}>
          <bdi>{profile.fullName}</bdi>
          <div>
            <span>
              {t.id}
              <strong dir="ltr">{profile.code}</strong>
            </span>
            <span>
              {t.since}
              <strong>
                {new Date(profile.createdAt).toLocaleDateString(language, {
                  month: "short",
                  year: "numeric",
                  timeZone,
                })}
              </strong>
            </span>
          </div>
        </div>
      ) : (
        <div className={s.script}>{tier ?? t.card}</div>
      )}
    </div>
  )
}

export default function Deck(props: Props) {
  const frame = useRef(0)
  const bounds = useRef<DOMRect | null>(null)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function reset(event: PointerEvent<HTMLDivElement>) {
    cancelAnimationFrame(frame.current)
    bounds.current = null
    event.currentTarget.removeAttribute("style")
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const el = event.currentTarget
    const rect = (bounds.current ??= el.getBoundingClientRect())
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    const tilt = event.pointerType === "mouse" ? 4 : 0
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--rx", (1 - 2 * y) * tilt + "deg")
      el.style.setProperty("--ry", (2 * x - 1) * tilt + "deg")
      el.style.setProperty("--shine", (x - 0.5) * 85 + "%")
    })
  }
  return (
    <div
      data-deck=""
      className={props.profile ? s.personal : s.deck}
      onPointerMove={move}
      onPointerDown={move}
      onPointerCancel={reset}
      onPointerLeave={reset}
      onPointerUp={reset}
    >
      <div className={s.depth}>
        {!props.profile && (
          <div aria-hidden>
            <Card {...props} finish={{ material: "obsidian" }} />
            <Card {...props} finish={{ material: "silver" }} />
          </div>
        )}
        <Card {...props} />
      </div>
    </div>
  )
}
