import type { SourceActivity, TradingEnvironment } from "../../../shared/contract"
import { money } from "@/lib/format"
import { reasonText } from "@/lib/reasons"
import { filledUsd } from "./amounts"
import { CARRIED_ON, HELD_FOR_OWNER, isOpenCall, isOwnerSale, orderOutcome, partOutcomes, shownOrders, waitingAccounts } from "./outcome"

// How a post ended, in the four words every list of posts files it under, and the day in money.

export type Bucket = "traded" | "waiting" | "skipped" | "ignored"
/** What needs the owner first. */
export const BUCKETS: Bucket[] = ["waiting", "traded", "skipped", "ignored"]
export const BUCKET_LABEL: Record<Bucket, string> = { traded: "Traded", waiting: "Waiting", skipped: "Skipped", ignored: "Ignored" }

/** The tabs over every list of posts (Activity, a guru's page): All, then each way a post can end. */
export type PostFilter = "all" | Bucket
export const POST_TABS: { value: PostFilter; label: string }[] = [{ value: "all", label: "All" }, ...BUCKETS.map((b) => ({ value: b, label: BUCKET_LABEL[b] }))]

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

/** The day `days` after (negative: before) `key`. */
export function shiftDay(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10)
}

// ── The line at the top of the page: the day in money, then the calls that wait ──

export interface DaySummary {
  /**
   * "Bought $99.94 in 1 order, sold $53.20 in 1 order." or "Nothing was bought or sold."
   * Each kind of money is named ("Real money: bought $250.00 in 1 order. Paper: bought $99.94 in 1 order.") unless every
   * account of the setup is that one kind, so paper money never reads as real.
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
 * kind of account the post says it reached. `setup` is the kind of each account the owner has, null until they are read.
 * Never a gain or a loss: the page does not load one.
 */
export function daySummary(posts: SourceActivity[], key: string, zone: string | undefined, now: Date, skipped = noneSkipped, setup: TradingEnvironment[] | null = null): DaySummary {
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
    kind,
    label,
    words: (["buy", "sell"] as const)
      .filter((side) => kinds[kind][side].orders > 0)
      .map((side) => `${side === "buy" ? "bought" : "sold"} ${money(kinds[kind][side].usd)} in ${kinds[kind][side].orders} ${kinds[kind][side].orders === 1 ? "order" : "orders"}`)
      .join(", "),
  })).filter((kind) => kind.words)
  const [only] = said
  // The label goes only when nothing else could be meant: one kind of money, and every account the owner has is that kind.
  const plain = said.length === 1 && only!.kind !== "unknown" && setup !== null && setup.length > 0 && setup.every((kind) => kind === only!.kind)
  return {
    trades: !only ? "Nothing was bought or sold." : plain ? `${only.words[0]!.toUpperCase()}${only.words.slice(1)}.` : said.map((kind) => `${kind.label}: ${kind.words}.`).join(" "),
    waiting: waiting[0] ? { text: `${waiting.length} ${waiting.length === 1 ? "call is" : "calls are"} waiting for you`, accountId: waitingAccounts(waiting[0])[0]! } : null,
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
