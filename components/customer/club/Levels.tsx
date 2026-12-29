import type { PublicProgram } from "@/features/loyalty/public-program"
import { benefits } from "@/features/storefront/i18n/benefits"
import { club } from "@/features/storefront/i18n/club"
import type { Language } from "@/lib/types"
import { formatMajorUnitsInput as amount } from "@/lib/money"
import { Card } from "./Card"
import s from "./club.module.css"

export default function Levels({ program, language, name }: { program: PublicProgram; language: Language; name: string }) {
  const b = benefits[language], t = club[language]
  const { levels, stamps } = program
  const names = levels.map(({ presentation, rank }) => presentation?.names[language] || [t.member,t.silver,t.gold][rank] || String(rank + 1))
  const reward = stamps?.kind === "fixed" ? amount(stamps.value) + " " + b.voucher
    : stamps?.kind === "percent" ? stamps.value / 100 + "% " + b.off : stamps?.names?.[language] || b.mystery
  return <>
    {stamps && <section className={s.punch}>
      <div>
        <small>{b.stamps}</small>
        <h2>{b.collect} {stamps.goal} {b.win} <bdi>{reward}</bdi></h2>
        <p>{b.rule(amount(stamps.minimum), stamps.daily)}</p>
        {!stamps.kind && <p>{b.pending}</p>}
      </div>
      <div className={s.paper} aria-hidden>
        <strong>{name}</strong>
        <div>{Array.from({ length: Math.min(stamps.goal, 10) }, (_, i) =>
          <span key={i}>{i === Math.min(stamps.goal,10)-1 ? "✦" : i===8 && stamps.goal>10 ? "…" : i+1}</span>)}</div>
        <small>{b.stamps} · {stamps.goal}</small>
      </div>
    </section>}
    <section className={s.levels}>
      <small>{b.levels}</small>
      <h2>{b.title}</h2>
      <p>{b.lead}</p>
      {levels.map(({rank,threshold,bps,presentation}, i) =>
        <div className={s.level} key={rank}>
          <div>
            <h3><bdi>{threshold ? amount(threshold)+" TND" : b.free}</bdi> <span>{threshold ? b.spent : b.join}</span></h3>
            <small>{names[i]}</small>
            <div className={s.mini} aria-hidden>
              <Card name={name} language={language} tier={names[i]} finish={presentation ?? {material: i===0?"ivory":i===1?"silver":"obsidian"}} />
            </div>
          </div>
          <div>
            {i>0 && <p>{b.plus} {names[i-1]} +</p>}
            <ul>
              {i===0 && <><li>{b.earn}</li><li>{b.unlock}</li></>}
              {bps>0 && <li><bdi>{bps/100}%</bdi> {b.off}</li>}
              {presentation?.benefits[language] && <li>{presentation.benefits[language]}</li>}
              <li>{names[i]} · {b.card}</li>
            </ul>
            {i===0 && <div className={s.milestones}>
              <div><strong>250</strong>{b.start}</div>
              <div><strong>500</strong>5 {b.voucher}</div>
              <div><strong>1,000</strong>10 {b.voucher}</div>
            </div>}
          </div>
        </div>)}
    </section>
  </>
}
