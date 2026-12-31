import { Fragment } from "react"
import { Mail, Plus, Gift, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Draft } from "@/features/communications/campaign"
import { campaignLabel } from "@/features/admin/i18n/campaigns"
import { dictionary } from "@/features/admin/i18n/administration"
import type { Language } from "@/lib/types"
import s from "./workspace.module.css"
import c from "./campaigns.module.css"
export const counts = [
  "total",
  "attempts",
  "pending",
  "processing",
  "accepted",
  "failed",
  "uncertain",
  "stopped",
  "issued",
  "redeemed",
] as const
export type Row = Record<(typeof counts)[number], number> & {
  id: string
  state: "draft" | "published" | "paused" | "canceled"
  content: Draft
  revision: number
  due: string | null
  zone: string
  cost: string
  created_at: string
  cutoff: string | null
  started: string | null
}
export type Directory = {
  now: number
  rows: Row[]
  more: boolean
  capacity: "ready" | "off" | "limited" | "blocked"
  stats: Record<"accepted" | "pending" | "failed" | "uncertain", number>
}

export function campaignState(r: Row, now: number) {
  return r.state !== "published"
    ? r.state
    : Number(r.due) > now
      ? "scheduled"
      : r.processing
        ? "processing"
        : r.pending
          ? "eligible"
          : "complete"
}
type Filter = { q: string; filter: string; page: number }
export function CampaignDirectory({
  locked,
  directory,
  l,
  notice,
  filter,
  list,
  open,
  setActivity,
  audience,
  date,
  send,
  ask,
}: {
  locked: boolean
  directory?: Directory
  l: Language
  notice: string
  filter: Filter
  list: (f: Filter) => void
  open: (row?: Row, duplicate?: boolean) => void
  setActivity: (v: boolean) => void
  audience: (d: Draft) => string
  date: (ms: string, zone: string) => string
  send: (b: Record<string, unknown>) => Promise<void>
  ask: (o: { title: string; description: string; run: () => void }) => void
}) {
  const w = campaignLabel(l),
    a = dictionary(l)
  return (
    <>
      {" "}
      <div className={c.bar}>
        <h2>{a("campaigns")}</h2>
        <div className={s.actions}>
          <Button variant="outline" onClick={() => setActivity(true)}>
            <Mail />
            {w("activity")}
          </Button>
          <Button disabled={locked || !directory} onClick={() => open()}>
            <Plus />
            {w("create")}
          </Button>
        </div>
      </div>
      {directory && (
        <>
          <div className={c.summary}>
            {(["pending", "accepted", "failed", "uncertain"] as const).map(
              (k) => (
                <div key={k}>
                  {w(k)}
                  <strong>{directory.stats[k]}</strong>
                </div>
              )
            )}
          </div>
          <div className={c.bar}>
            <small>{w("recent")}</small>
            <strong className={c.state}>{w(directory.capacity)}</strong>
          </div>
        </>
      )}
      <form
        className={c.filters}
        onReset={() => {
          if (filter.page || filter.q || filter.filter)
            list({ q: "", filter: "", page: 0 })
        }}
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          list({
            q: String(f.get("q")),
            filter: String(f.get("state")),
            page: 0,
          })
        }}
      >
        <Fragment key={JSON.stringify(filter)}>
          <label>
            {w("search")}
            <input
              name="q"
              type="search"
              maxLength={120}
              defaultValue={filter.q}
            />
          </label>
          <label>
            {w("status")}
            <select name="state" defaultValue={filter.filter}>
              <option value="">{w("status")}</option>
              {(["draft", "published", "paused", "canceled"] as const).map(
                (k) => (
                  <option key={k} value={k}>
                    {w(k)}
                  </option>
                )
              )}
            </select>
          </label>
        </Fragment>
        <Button variant="outline" type="submit">
          {w("refresh")}
        </Button>
        <Button variant="ghost" type="reset">
          {a("clear")}
        </Button>
      </form>
      {!directory ? (
        !notice && (
          <div className={c.skeleton} role="status">
            {a("loading")}
          </div>
        )
      ) : !directory.rows.length ? (
        <div className={c.empty}>
          <Send size={28} />
          <h3>{w(filter.q || filter.filter ? "nothing" : "empty")}</h3>
          <p>{a("campaignsIntro")}</p>
        </div>
      ) : (
        directory.rows.map((r) => {
          const state = campaignState(r, directory.now)
          return (
            <article key={r.id} className={c.row}>
              <div>
                <h3>
                  <bdi>{r.content.name}</bdi> ·{" "}
                  <span className={c.state}>{w(state)}</span>
                </h3>
                <small>
                  {audience(r.content)}{" "}
                  {r.content.reward && (
                    <Gift className="inline" size={16} aria-label={a("gift")} />
                  )}
                </small>
              </div>
              <div>
                {w(r.due ? "when" : "created")}
                <small>{date(r.due || r.created_at, r.zone)}</small>
              </div>
              <div>
                {r.state !== "draft" && (
                  <>
                    {w("total")} · {r.total}
                    {!!(r.failed + r.uncertain) && (
                      <small>
                        {w("failed")} {r.failed} · {w("uncertain")}{" "}
                        {r.uncertain}
                      </small>
                    )}
                  </>
                )}
              </div>
              <div className={c.bar}>
                <Button
                  disabled={locked && r.state === "draft"}
                  variant="outline"
                  onClick={() => open(r)}
                >
                  {w(r.state === "draft" ? "edit" : "results")}
                </Button>
                {!locked && (
                  <details>
                    <summary>{w("actions")}</summary>
                    <Button variant="ghost" onClick={() => open(r, true)}>
                      {w("duplicate")}
                    </Button>
                    {(r.state === "published" || r.state === "paused") &&
                      r.pending > 0 &&
                      (
                        [
                          r.state === "paused" ? "resume" : "pause",
                          "cancel",
                        ] as const
                      ).map((action) => (
                        <Button
                          key={action}
                          variant="ghost"
                          onClick={() =>
                            ask({
                              title: w(action),
                              description:
                                r.content.name +
                                "\n" +
                                w(
                                  action === "resume"
                                    ? "resumeHint"
                                    : "stopHint"
                                ),
                              run: () =>
                                void send({
                                  action,
                                  id: r.id,
                                  revision: r.revision,
                                  confirm: true,
                                }),
                            })
                          }
                        >
                          {w(action)}
                        </Button>
                      ))}
                  </details>
                )}
              </div>
            </article>
          )
        })
      )}
      <div className={s.actions}>
        {filter.page > 0 && (
          <Button onClick={() => list({ ...filter, page: filter.page - 1 })}>
            {a("previous")}
          </Button>
        )}
        {directory?.more && (
          <Button onClick={() => list({ ...filter, page: filter.page + 1 })}>
            {a("next")}
          </Button>
        )}
      </div>
    </>
  )
}
