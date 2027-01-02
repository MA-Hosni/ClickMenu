import type { ClubData } from "./read"
import { createClubReads } from "./reads"

type Selection = {
  section: string
  member?: string
  page?: string
  [key: string]: unknown
}

export function profileKey(q: Selection) {
  if (
    !q.member ||
    !["summary", "visits", "history", "mail"].includes(q.section)
  )
    return ""
  const body: Record<string, unknown> = {
    action: "read",
    member: q.member,
    section: q.section,
  }
  if (q.section !== "summary" && Number(q.page))
    body.page = String(Number(q.page))
  const filters =
    q.section === "history"
      ? ["origin", "state", "definition", "day", "q"]
      : q.section === "visits"
        ? ["visit", "redemption"]
        : []
  for (const field of filters) if (q[field]) body[field] = q[field]
  return JSON.stringify(body)
}

function evict(keys: string[], active: Set<string>) {
  const remove = new Set<string>()
  const members = new Set<string>()
  const groups = new Map<string, number>()
  let pages = 0
  // Pin subscriptions first, then retain in most recently requested order.
  for (const key of [
    ...active,
    ...keys.reverse().filter((k) => !active.has(k)),
  ]) {
    const { member, section } = JSON.parse(key)
    const group = JSON.stringify([member, section])
    const count = groups.get(group) ?? 0
    if (
      !active.has(key) &&
      ((!members.has(member) && members.size >= 5) ||
        (section !== "summary" && (pages >= 20 || count >= 3)))
    ) {
      remove.add(key)
      continue
    }
    members.add(member)
    if (section !== "summary") pages++
    groups.set(group, count + 1)
  }
  return remove
}

export async function readProfile(body: string, signal: AbortSignal) {
  const start = Date.now()
  const response = await fetch("/api/admin/club", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    signal,
    body,
  })
  signal.throwIfAborted()
  if (response.status === 401 || response.status === 403)
    return { denied: true } as const
  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"))
    return { retry: Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 1 }
  }
  if (!response.ok) throw Error()
  const data: ClubData = await response.json()
  signal.throwIfAborted()
  const { member, section } = JSON.parse(body)
  const { people, detail, config, expiresAt, tiers, grants, offers } = data
  const person = people?.[0]
  const day = Number(config.directoryDayMs)
  if (
    !Number.isSafeInteger(expiresAt) ||
    !Number.isSafeInteger(day) ||
    day < 0 ||
    day > 93600000 ||
    typeof config.zone !== "string" ||
    typeof config.revision !== "string" ||
    !Array.isArray(people) ||
    people.length !== 1 ||
    person.id !== member ||
    ![person.full_name, person.code, person.revision].every(
      (v) => typeof v === "string" && v
    ) ||
    !Number.isInteger(person.rank) ||
    !Array.isArray(tiers) ||
    !tiers.length ||
    !Array.isArray(offers) ||
    !detail ||
    (detail.rewardBoundary != null &&
      !Number.isSafeInteger(Number(detail.rewardBoundary))) ||
    !Array.isArray(grants) ||
    grants.length > 21 ||
    !grants.every(
      (g) =>
        typeof g.id === "string" &&
        typeof g.state === "string" &&
        Number.isFinite(Number(g.expires_at))
    ) ||
    (section === "summary" &&
      (!detail.finances ||
        !Array.isArray(detail.frequent) ||
        !Number.isInteger(person.visits) ||
        ![
          person.phone,
          person.email,
          person.birthday,
          person.language,
          person.spend,
        ].every((v) => typeof v === "string"))) ||
    (section === "visits" &&
      (!Array.isArray(detail.visits) ||
        detail.visits.length > 21 ||
        !detail.visits.every(
          (v) =>
            typeof v.visit_id === "string" &&
            Array.isArray(v.items) &&
            v.items.every((i) => Array.isArray(i.options))
        ))) ||
    (section === "mail" &&
      (!Array.isArray(detail.mail) ||
        detail.mail.length > 21 ||
        !detail.mail.every(
          (m) => typeof m.status === "string" && typeof m.purpose === "string"
        )))
  )
    throw Error()
  new Intl.DateTimeFormat("en", { timeZone: config.zone })
  // The endpoint also serves the reward library. Only replacement forms need its options.
  if (
    !grants.some((g) => g.replaceable && !g.replaced) ||
    section !== "history"
  )
    data.offers = []
  // Summary contains daily loyalty terms. History uses absolute grant
  // boundaries and must not clear unrelated pages at restaurant midnight.
  const deadline = Math.min(
    section === "summary" ? start + day : Infinity,
    detail.rewardBoundary == null ? Infinity : Number(detail.rewardBoundary)
  )
  return { data, until: expiresAt, rollover: Infinity, deadline }
}

export function createProfiles(expire: () => void) {
  const pages = createClubReads<ClubData>(readProfile, expire, {
    fresh: (key) => (JSON.parse(key).section === "mail" ? 30000 : 15000),
    retain: 60000,
    limit: 25,
    evict,
    conflicts: (old, next) =>
      old.config.revision !== next.config.revision ||
      (old.people[0].id === next.people[0].id &&
        (old.people[0].revision !== next.people[0].revision ||
          old.people[0].rank !== next.people[0].rank ||
          old.people[0].spend !== next.people[0].spend ||
          old.people[0].visits !== next.people[0].visits)),
  })
  const belongs = (member: string) => (key: string) =>
    JSON.parse(key).member === member
  return {
    ...pages,
    identity: (member: string) => pages.latest(belongs(member)),
    invalidate: (member?: string) =>
      pages.purge(member ? belongs(member) : undefined),
  }
}
