import type { AccountOverview, GuruDayStats, GuruPerformance, SourceActivity, TradingConfiguration, TradingEnvironment } from "../../../shared/contract"
import { num } from "../activity/amounts"
import { isOpenCall, orderOutcome, isOwnerSale, cardOutcome, partOutcomes, shownOrders } from "../activity/outcome"
import { type Bucket, type Skipped, bucketOf } from "../activity/post-bucket"
import { readAsLine } from "../activity/reading"
import { groupByDay } from "../activity/time"
import { signedMoney } from "@/lib/format"

// The gurus a saved setup copies, and what their pages show (GuruDirectory, GuruFeed, GuruStats, GuruHoldings).

export interface Guru {
  id: string
  name: string
  /** The accounts their calls go to, once each, with whether each is paper or live. */
  accounts: { id: string; environment: TradingEnvironment | null }[]
  /** Where their sheet opens in Connections (`guru:<n>`): the setup's first route for them. */
  setupIndex: number
}

/** One entry per guru the setup routes, named by their profile and sorted by name. */
export function guruDirectory(config: TradingConfiguration | null | undefined): Guru[] {
  const byId = new Map<string, Guru>()
  for (const [index, route] of (config?.routes ?? []).entries()) {
    const profile = config!.profiles.find((p) => p.profile_revision === route.profile_revision)
    const guru = byId.get(route.guru_id) ?? { id: route.guru_id, name: profile?.display_name ?? route.guru_id, accounts: [], setupIndex: index }
    for (const { account_id } of route.connections) {
      if (!guru.accounts.some((a) => a.id === account_id)) {
        guru.accounts.push({ id: account_id, environment: config!.accounts.find((a) => a.id === account_id)?.environment ?? null })
      }
    }
    byId.set(route.guru_id, guru)
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
}

export const guruName = (gurus: Guru[], id: string | null) => (id ? (gurus.find((g) => g.id === id)?.name ?? id) : "Unknown guru")

// ── What each account did with a guru's post, short enough for a feed row ──

export type OutcomeKind = "traded" | "notTraded" | "waiting" | "working" | "settled"

export interface GuruAccountOutcome {
  accountId: string
  /** What the account did, such as "Not bought: the price ran above your limit". */
  summary: string
  kind: OutcomeKind
}

const CARRIED_ON = ["order_linked", "pending", "waiting_for_quote", "approved_by_owner"]

export function guruAccountOutcomes(post: SourceActivity, now: Date, skipped = false): GuruAccountOutcome[] {
  const card = cardOutcome(post, now, skipped)
  return post.destinations.map((d, index) => {
    const account = card.accounts[index]!
    const [first, ...rest] = account.results
    const summary = rest.length > 0 ? `${first!.headline} and ${rest.length} more` : (first?.headline ?? "")
    const orders = shownOrders(d).filter((o) => !isOwnerSale(o)).map((o) => orderOutcome(o))
    let kind: OutcomeKind
    if (account.waits) kind = "waiting"
    // A stop resting at Alpaca is a trade made, as a filled order is.
    else if (orders.some((o) => o.kind === "filled" || o.kind === "partly" || o.kind === "stop")) kind = "traded"
    else if (orders.some((o) => o.kind === "working" || o.kind === "review")) kind = "working"
    else if (orders.length > 0 || partOutcomes(d).some((o) => !CARRIED_ON.includes(o)) || ["stale", "out_of_order", "ignored"].includes(d.status)) kind = "notTraded"
    else kind = "settled"
    return { accountId: d.account_id, summary, kind }
  })
}

// ── The timeline ──

export interface Entry {
  post: SourceActivity
  readAs: string
  accounts: GuruAccountOutcome[]
  /** The owner skipped its call: it reads as skipped, not as waiting, as in Activity. */
  skipped: boolean
  /** How the post ended, in Activity's words; null while it is not read yet. */
  bucket: Bucket | null
}

export interface Day {
  label: string
  entries: Entry[]
}

export interface Feed {
  days: Day[]
  waitingCount: number
}

/**
 * One guru's posts, newest first, grouped by day. `day` is the engine's count for the guru: the posts it holds
 * as waiting are listed whether or not they are among the pages loaded. A call the owner `skipped` is not waiting.
 */
export function buildFeed(guruId: string, loaded: SourceActivity[], day: GuruDayStats | undefined, now: Date, skipped: Skipped = () => false): Feed {
  const waiting = (day?.waiting ?? []).filter((p) => isOpenCall(p, now))
  const waitingIds = new Set(waiting.map((p) => p.sequence))
  const posts = [...waiting, ...loaded.filter((p) => !waitingIds.has(p.sequence))]
    .filter((p) => p.guru_id === guruId)
    .sort((a, b) => Date.parse(b.source_at) - Date.parse(a.source_at) || b.sequence - a.sequence)
  const entries = posts.map((post): Entry => {
    const isSkipped = skipped(post)
    return { post, readAs: readAsLine(post), accounts: guruAccountOutcomes(post, now, isSkipped), skipped: isSkipped, bucket: bucketOf(post, now, isSkipped) }
  })
  const days = groupByDay(entries, (e) => e.post.source_at, now).map(({ label, items }): Day => ({ label, entries: items }))
  return { days, waitingCount: entries.filter((e) => e.bucket === "waiting").length }
}

// ── Today's numbers and what is held ──

export interface Stats {
  /** Null until the engine's counts for the day are read: before that a zero would be a guess. */
  postsToday: number | null
  tradedToday: number | null
  waiting: number
}

export const guruStats = (day: GuruDayStats | undefined, waiting: number, isRead: boolean): Stats => ({
  postsToday: isRead ? (day?.posts ?? 0) : null,
  tradedToday: isRead ? (day?.traded ?? 0) : null,
  waiting,
})

export interface Holdings {
  cost: number
  gain: number
  stocks: number
}

/** "−$156.74 in 2 stocks": how what is held stands against what it cost. */
export const heldLine = (h: Holdings) => `${signedMoney(h.gain)} in ${h.stocks === 1 ? "1 stock" : `${h.stocks} stocks`}`

/** What the owner holds from one guru's calls, in the accounts the setup copies into; none while nothing is held. */
export function guruHoldings(guruId: string, accounts: AccountOverview[], setUpIds: Set<string>): Holdings | null {
  const lots = accounts
    .filter((a) => setUpIds.has(a.account_id))
    .flatMap((a) => a.positions.flatMap((p) => p.lots.filter((l) => l.guru_id === guruId && (num(l.remaining_qty) ?? 0) > 0).map((lot) => ({ lot, symbol: p.symbol }))))
  if (lots.length === 0) return null
  return {
    cost: lots.reduce((sum, { lot }) => sum + (num(lot.remaining_qty) ?? 0) * (num(lot.average_price) ?? 0), 0),
    gain: lots.reduce((sum, { lot }) => sum + (num(lot.unrealized_pl) ?? 0), 0),
    stocks: new Set(lots.map((l) => l.symbol)).size,
  }
}

// ── The performance chart ──

export type TrendRange = "7d" | "30d" | "90d" | "all"

export const TREND_RANGES: { value: TrendRange; label: string; days: number | null }[] = [
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "30d", label: "Last 30 days", days: 30 },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "all", label: "All time", days: null },
]

export interface TrendRow {
  day: string
  value: number
}

const DAY = 86_400_000
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const dayBefore = (day: string) => isoDay(Date.parse(`${day}T12:00:00Z`) - DAY)

/**
 * The cumulative realized profit by day inside a window, starting from what stood the day before it began (nothing, for all
 * time), so the line has somewhere to start. Empty when no sale closed inside the window.
 * shortcut: the window edge is a UTC day, not the Settings zone's, fine for a chart, never used for money.
 */
export function trendRows(series: GuruPerformance["series"], days: number | null, now: Date): TrendRow[] {
  const points = series.map((p) => ({ day: p.day, value: Number(p.cumulative_usd) }))
  const cutoff = days === null ? null : isoDay(now.getTime() - days * DAY)
  const inside = cutoff === null ? points : points.filter((p) => p.day >= cutoff)
  const first = inside[0]
  if (!first) return []
  const start = cutoff === null ? 0 : (points.filter((p) => p.day < cutoff).at(-1)?.value ?? 0)
  return [{ day: dayBefore(cutoff ?? first.day), value: start }, ...inside]
}

// ── The ticker a post is about ──

/** The first stock a post named or traded, for its logo; none for chat. */
export function postSymbol(post: SourceActivity): string | null {
  return post.instructions[0]?.symbol ?? post.stops?.[0]?.symbol ?? post.destinations.flatMap((d) => d.orders ?? [])[0]?.symbol ?? null
}

/** Win rate as a fraction; null with no closed trade, since 0 of 0 is not a rate. */
export const winRate = (p: Pick<GuruPerformance, "winning_trades" | "closed_trades">) => (p.closed_trades > 0 ? p.winning_trades / p.closed_trades : null)
