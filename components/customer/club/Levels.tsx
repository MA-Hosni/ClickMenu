import { useEffect, useRef, type CSSProperties } from "react"
import type { PublicProgram } from "@/features/loyalty/public-program"
import { benefits,publishedCopy } from "@/features/storefront/i18n/benefits"
import { club } from "@/features/storefront/i18n/club"
import type { Language } from "@/lib/types"
import { formatMinorUnits, formatTndPrice } from "@/lib/money"
import { Card } from "./Card"
import s from "./club.module.css"

type Stamps = NonNullable<PublicProgram["stamps"]>

export function stampHeadline(stamps: Stamps, language: Language) {
  const b = benefits[language]
  const { kind, names, goal, maximum, value } = stamps
  const target = names?.[language]
  let prize = null
  if (kind === "fixed") prize = b.fixed(formatMinorUnits(maximum ? Math.min(maximum, value) : value, language))
  else if (kind === "percent") prize = b.percent((value / 100).toLocaleString(language + "-TN"))
  else if (maximum) prize = b.capped(formatMinorUnits(maximum, language))
  else if (kind === "choice") prize = b.choice
  else if (target) prize = kind === "dish" ? b.dish(target) : b.category(target)
  return b.collect(goal, prize)
}

function useEntrance() {
  const target = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!target.current || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        entry.target.setAttribute("data-seen", "")
        observer.disconnect()
      }
    })
    observer.observe(target.current)
    return () => observer.disconnect()
  }, [])
  return target
}

export function StampCard({ goal, name, label, earned }: { earned?:number; goal: number; name: string; label: string }) {
  const columns =
    goal <= 5 ? goal : goal % 5 === 0 ? 5 : goal % 4 === 0 ? 4 : Math.ceil(goal / Math.ceil(goal / 5))
  const paper = useEntrance()
  return (
    <div ref={paper} data-stamps className={s.paper} aria-hidden>
      <strong>{name}</strong>
      {goal > 24 ? (
        <bdi>✦ × {earned!==undefined?earned+" / ":""}{goal}</bdi>
      ) : (
        <div style={{ "--columns": columns } as CSSProperties}>
          {Array.from({ length: goal }, (_, i) => (
            <span key={i} data-earned={earned!==undefined&&i<earned||undefined} style={{ animationDelay: i * 35 + "ms" }}>
              {earned!==undefined&&i<earned?"✓":i === goal - 1 ? "✦" : i + 1}
            </span>
          ))}
        </div>
      )}
      <small>
        {label} · {goal}
      </small>
    </div>
  )
}

export default function Levels({
  program,
  language,
  name,
}: {
  program: PublicProgram
  language: Language
  name: string
}) {
  const b = publishedCopy(language,program.points),
    t = club[language]
  const { levels, stamps } = program
  const milestones = useEntrance()
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = track.current!
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-node]"))
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0
    if (!nodes.length) return
    function draw() {
      frame = 0
      // Read geometry together before writing any styles. The same cutoff drives ink and nodes.
      const rects = nodes.map((node) => node.getBoundingClientRect())
      const centers = rects.map((rect) => rect.top + rect.height / 2)
      const end = centers[centers.length - 1]
      const cutoff = reduced.matches ? end : Math.min(end, Math.max(centers[0], innerHeight * 0.62))
      const zoom = rects[0].height / nodes[0].offsetHeight || 1
      root.style.setProperty("--length", (end - centers[0]) / zoom + "px")
      root.style.setProperty("--progress", (cutoff - centers[0]) / zoom + "px")
      nodes.forEach((node, i) => node.parentElement!.toggleAttribute("data-reached", centers[i] <= cutoff))
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(root)
    nodes.forEach((node) => observer.observe(node.parentElement!))
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    reduced.addEventListener("change", schedule)
    draw()
    return () => {
      observer.disconnect()
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      reduced.removeEventListener("change", schedule)
      cancelAnimationFrame(frame)
    }
  }, [levels, language])
  const names = levels.map(
    ({ presentation, rank }) =>
      presentation?.names[language] || [t.member, t.silver, t.gold][rank] || String(rank + 1)
  )
  return (
    <>
      {stamps && (
        <section className={s.punch}>
          <div>
            <small>{b.stamps}</small>
            <h2>{stampHeadline(stamps, language)}</h2>
            {stamps.kind && (
              <a
                href="#stamp-terms"
                onClick={(event) => {
                  const details = document.getElementById("stamp-terms")
                  if (!details) return
                  // Preserve the table entry fragment while navigating to the local terms.
                  event.preventDefault()
                  details.setAttribute("open", "")
                  details.querySelector("summary")?.focus({ preventScroll: true })
                  details.scrollIntoView({ block: "start" })
                }}
              >
                {b.conditions}
              </a>
            )}
          </div>
          <StampCard goal={stamps.goal} name={name} label={b.sample} />
        </section>
      )}
      <section className={s.levels}>
        <small>{b.levels}</small>
        <h2>{b.title}</h2>
        <p>{b.qualify}</p>
        <div className={s.track} ref={track}>
          <div aria-hidden data-rail className={s.rail} />
          {levels.map(({ rank, threshold, bps, presentation }, i) => (
            <div className={s.level} key={rank}>
              <span data-node aria-hidden className={s.node} />
              <div>
                <h3>
                  <bdi>{threshold ? formatTndPrice(threshold, language) : b.free}</bdi>{" "}
                  <span>{threshold ? b.spent : b.join}</span>
                </h3>
                <small>{names[i]}</small>
                <div className={s.mini} aria-hidden>
                  <Card
                    name={name}
                    language={language}
                    tier={names[i]}
                    finish={presentation ?? { material: i === 0 ? "ivory" : i === 1 ? "silver" : "obsidian" }}
                  />
                </div>
              </div>
              <div>
                <p>{i === 0 ? b.dayOne : b.support(names[i])}</p>
                <ul>
                  {i === 0 && program.points && (
                    <>
                      <li>{b.earn}</li>
                      {b.unlock&&<li>{b.unlock}</li>}
                    </>
                  )}
                  {bps > 0 && (
                    <li>
                      <bdi>{(bps / 100).toLocaleString(language + "-TN")}%</bdi> {b.off}
                    </li>
                  )}
                  {presentation?.benefits[language] && <li>{presentation.benefits[language]}</li>}
                  <li>
                    {names[i]} · {b.card}
                  </li>
                </ul>
                {i===0 && program.points && (!!program.points.welcome||!!b.steps.length) && (
                  <div className={s.milestones} ref={milestones}>
                    {!!program.points.welcome&&<div><strong>{program.points.welcome}</strong>{b.start}</div>}
                    {b.steps.map(step=><div key={step.threshold}><strong>{step.threshold.toLocaleString(language==="fr"?"fr":"en")}</strong>{step.prize}</div>)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
