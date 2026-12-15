import type { SourceActivity } from "../../../shared/contract"
import { money } from "@/lib/format"
import { reasonText } from "@/lib/reasons"
import { filledUsd } from "./amounts"
import { CARRIED_ON, HELD_FOR_OWNER, isOpenCall, isOwnerSale, orderOutcome, partOutcomes, shownOrders, waitingAccounts } from "./outcome"

// How a post ended, in the four words the page counts by, and the counts the page's cards and charts draw.

export type Bucket = "traded" | "waiting" | "skipped" | "ignored"
export const BUCKETS: Bucket[] = ["traded", "waiting", "skipped", "ignored"]
export const BUCKET_LABEL: Record<Bucket, string> = { traded: "Traded", waiting: "Waiting", skipped: "Skipped", ignored: "Ignored" }

/** Whether the owner skipped the post's call (the account page's list): Activity is told, so no surface counts a skipped call as waiting. */
export type Skipped = (post: SourceActivity) => boolean
const noneSkipped: Skipped = () => false

/** Chat is ignored; a call held for the owner is waiting, unless they skipped it; an order that went out is traded; any other post was skipped. A post not read yet is none of them. */
export function bucketOf(post: SourceActivity, now: Date, skipped = false): Bucket | null {
  if (post.decision === "ignore") return "ignored"
  if (!skipped && isOpenCall(post, now)) return "waiting"
  if (post.decision === null) return null
  const orders = post.destinations.flatMap(shownOrders).filter((o) => !isOwnerSale(o))
  // A stop resting at Alpaca counts as traded; a stop skipped because the account does not follow stops counts as skipped.
  return orders.some((o) => ["filled", "partly", "working", "stop"].includes(orderOutcome(o).kind)) ? "traded" : "skipped"
}

// ── Days, in the zone the app shows times in ──

const formatters = new Map<string | undefined, Intl.DateTimeFormat>()
function parts(at: Date, zone: string | undefined) {
  let f = formatters.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    formatters.set(zone, f)
  }
  return Object.fromEntries(f.formatToParts(at).map((p) => [p.type, p.value]))
}

/** "2026-11-04": the calendar day of `at` in `zone`. */
export function dayKey(at: Date, zone: string | undefined): string {
  const p = parts(at, zone)
  return `${p.year}-${p.month}-${p.day}`
}

const hourOf = (at: Date, zone: string | undefined) => Number(parts(at, zone).hour)

/** The day `days` before (negative: after) `key`. */
export function shiftDay(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10)
}

/** "Nov 4" */
export const dayName = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })

// ── The four cards: one day's counts, and each count by hour ──

export type Metric = "posts" | Bucket
export interface DayCounts {
  total: Record<Metric, number>
  /** Each metric's count for each hour of the day, 0 to 23. */
  hours: Record<Metric, number[]>
}

export function dayCounts(posts: SourceActivity[], key: string, zone: string | undefined, now: Date, skipped = noneSkipped): DayCounts {
  const metrics: Metric[] = ["posts", ...BUCKETS]
  const counts: DayCounts = {
    total: Object.fromEntries(metrics.map((m) => [m, 0])) as Record<Metric, number>,
    hours: Object.fromEntries(metrics.map((m) => [m, Array<number>(24).fill(0)])) as Record<Metric, number[]>,
  }
  for (const post of posts) {
    const at = new Date(post.source_at)
    if (dayKey(at, zone) !== key) continue
    const hour = hourOf(at, zone)
    const bucket = bucketOf(post, now, skipped(post))
    for (const m of bucket ? (["posts", bucket] as const) : (["posts"] as const)) {
      counts.total[m]++
      counts.hours[m][hour]!++
    }
  }
  return counts
}

// ── The line above the cards: the day in money, then the calls that wait ──

export interface DaySummary {
  /**
   * "Bought $99.94 in 1 order, sold $53.20 in 1 order." or "Nothing was bought or sold."
   * With fills in both live and paper accounts: "Real money: bought $250.00 in 1 order. Paper: bought $99.94 in 1 order."
   */
  trades: string
  /** "2 calls are waiting for you", and the first account holding one, where they are answered. Null when none wait. */
  waiting: { text: string; accountId: string } | null
}

const tally = () => ({ buy: { usd: 0, orders: 0 }, sell: { usd: 0, orders: 0 } })
/** Real money first. An account that is not on record as live or paper is named as such: it is never passed off as paper. */
const KINDS = [
  ["live", "Real money"],
  ["paper", "Paper"],
  ["unknown", "Account type unknown"],
] as const

/**
 * What the day's posts bought and sold, by what filled (a partly filled order counts for its filled part), and the
 * calls of the day still open for the owner. Real and paper money are never added together: each fill counts for the
 * kind of account the post says it reached. Never a gain or a loss: the page does not load one.
 */
export function daySummary(posts: SourceActivity[], key: string, zone: string | undefined, now: Date, skipped = noneSkipped): DaySummary {
  const kinds = { live: tally(), paper: tally(), unknown: tally() }
  const waiting: SourceActivity[] = []
  for (const post of posts) {
    if (dayKey(new Date(post.source_at), zone) !== key) continue
    if (bucketOf(post, now, skipped(post)) === "waiting") waiting.push(post)
    for (const d of post.destinations) {
      const sides = kinds[d.environment === "live" || d.environment === "paper" ? d.environment : "unknown"]
      // The owner's own later sale of a lot is theirs, not the post's, as in the counts.
      for (const order of shownOrders(d).filter((o) => !isOwnerSale(o))) {
        const usd = filledUsd(order)
        if (usd === null) continue
        const side = sides[order.side === "sell" ? "sell" : "buy"]
        side.usd += usd
        side.orders++
      }
    }
  }
  const said = KINDS.map(([kind, label]) => ({
    label,
    words: (["buy", "sell"] as const)
      .filter((side) => kinds[kind][side].orders > 0)
      .map((side) => `${side === "buy" ? "bought" : "sold"} ${money(kinds[kind][side].usd)} in ${kinds[kind][side].orders} ${kinds[kind][side].orders === 1 ? "order" : "orders"}`)
      .join(", "),
  })).filter((kind) => kind.words)
  const [only] = said
  return {
    trades: !only ? "Nothing was bought or sold." : said.length === 1 ? `${only.words[0]!.toUpperCase()}${only.words.slice(1)}.` : said.map((kind) => `${kind.label}: ${kind.words}.`).join(" "),
    waiting: waiting[0] ? { text: `${waiting.length} ${waiting.length === 1 ? "call is" : "calls are"} waiting for you`, accountId: waitingAccounts(waiting[0])[0]! } : null,
  }
}

// ── The 30-day chart: posts per day by outcome ──

export interface DayRow extends Record<Bucket, number> {
  key: string
  label: string
}

/** The `days` days ending at `endKey`, oldest first, a row each even when nothing was posted. */
export function dayRows(posts: SourceActivity[], endKey: string, zone: string | undefined, now: Date, days = 30, skipped = noneSkipped): DayRow[] {
  const rows = Array.from({ length: days }, (_, i): DayRow => {
    const key = shiftDay(endKey, i + 1 - days)
    return { key, label: dayName(key), traded: 0, waiting: 0, skipped: 0, ignored: 0 }
  })
  const byKey = new Map(rows.map((r) => [r.key, r]))
  for (const post of posts) {
    const bucket = bucketOf(post, now, skipped(post))
    const row = bucket && byKey.get(dayKey(new Date(post.source_at), zone))
    if (row && bucket) row[bucket]++
  }
  return rows
}

// ── The mix chart: outcomes by guru, or the reasons posts were skipped ──

export interface GuruMix extends Record<Bucket, number> {
  guru: string
  total: number
}

/** One row per guru with posts in `rows`, most posts first. */
export function guruMix(posts: SourceActivity[], now: Date, nameOf: (id: string | null) => string, skipped = noneSkipped): GuruMix[] {
  const byGuru = new Map<string, GuruMix>()
  for (const post of posts) {
    const bucket = bucketOf(post, now, skipped(post))
    if (!bucket) continue
    const guru = nameOf(post.guru_id)
    const row = byGuru.get(guru) ?? { guru, traded: 0, waiting: 0, skipped: 0, ignored: 0, total: 0 }
    row[bucket]++
    row.total++
    byGuru.set(guru, row)
  }
  return [...byGuru.values()].sort((a, b) => b.total - a.total || a.guru.localeCompare(b.guru))
}

/** The flow of posts into the four outcomes, from the same per-guru counts the mix reads; an outcome nothing reached has no link. */
export function outcomeFlow(rows: GuruMix[]): { nodes: { id: string; label: string }[]; links: { source: string; target: string; value: number }[] } {
  return {
    nodes: [{ id: "posts", label: "Posts" }, ...BUCKETS.map((bucket) => ({ id: bucket, label: BUCKET_LABEL[bucket] }))],
    links: BUCKETS.map((bucket) => ({ source: "posts", target: bucket, value: rows.reduce((n, row) => n + row[bucket], 0) })).filter((link) => link.value > 0),
  }
}

/** Why a skipped post was not copied, each reason once; `accountId` keeps one account's. "Not copied" when nothing says why. */
export function skipReasonsOf(post: SourceActivity, accountId: string | null = null): string[] {
  const reasons = new Set<string>()
  for (const d of post.destinations) {
    if (accountId !== null && d.account_id !== accountId) continue
    for (const o of partOutcomes(d)) if (!CARRIED_ON.has(o) && !HELD_FOR_OWNER.has(o)) reasons.add(reasonText(o))
    if (["stale", "out_of_order"].includes(d.status)) reasons.add(reasonText(d.status))
  }
  return reasons.size > 0 ? [...reasons] : ["Not copied"]
}

/** Why posts were skipped, each reason counted once per post, most common first. */
export function skipReasons(posts: SourceActivity[], now: Date, top = 5, skipped = noneSkipped): { reason: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const post of posts) {
    if (bucketOf(post, now, skipped(post)) !== "skipped") continue
    for (const reason of skipReasonsOf(post)) counts.set(reason, (counts.get(reason) ?? 0) + 1)
  }
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)).slice(0, top)
}
