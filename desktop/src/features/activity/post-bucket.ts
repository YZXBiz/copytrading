import type { SourceActivity, TradingEnvironment } from "../../../shared/contract"
import { money } from "@/lib/format"
import { filledUsd } from "./amounts"
import { isOpenCall, isOwnerSale, orderOutcome, shownOrders } from "./outcome"

// How a post ended, in the four words every list of posts files it under, and the day in money.

export type Bucket = "traded" | "waiting" | "skipped" | "ignored"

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

// ── A day in money, for the band over its calls ──

/** Real money first. An account that is not on record as live or paper is named as such: it is never passed off as paper. */
const KINDS = [
  ["live", "Real money"],
  ["paper", "Paper"],
  ["unknown", "Account type unknown"],
] as const

/**
 * What a day's posts bought and sold, by what filled (a partly filled order counts for its filled part): "Bought $99.94, sold $53.20",
 * or null when nothing did. Real and paper money are never added together: each kind is named ("Real money: bought $250.00. Paper:
 * bought $99.94") unless every account of the setup is that one kind. `setup` is the kind of each account the owner has; `account`
 * narrows it to one of them. Never a gain or a loss.
 */
export function daySummary(posts: SourceActivity[], setup: TradingEnvironment[], account: string | null = null): string | null {
  const spent = { live: { buy: 0, sell: 0 }, paper: { buy: 0, sell: 0 }, unknown: { buy: 0, sell: 0 } }
  for (const post of posts) {
    for (const d of post.destinations) {
      if (account !== null && d.account_id !== account) continue
      const sides = spent[d.environment === "live" || d.environment === "paper" ? d.environment : "unknown"]
      // The owner's own later sale of a lot is theirs, not the post's, as in the counts.
      for (const order of shownOrders(d).filter((o) => !isOwnerSale(o))) sides[order.side === "sell" ? "sell" : "buy"] += filledUsd(order) ?? 0
    }
  }
  const said = KINDS.map(([kind, label]) => ({
    kind,
    label,
    words: (["buy", "sell"] as const)
      .filter((side) => spent[kind][side] > 0)
      .map((side) => `${side === "buy" ? "bought" : "sold"} ${money(spent[kind][side])}`)
      .join(", "),
  })).filter((kind) => kind.words)
  const [only] = said
  if (!only) return null
  // The label goes only when nothing else could be meant: one kind of money, and every account the owner has is that kind.
  const plain = said.length === 1 && only.kind !== "unknown" && setup.length > 0 && setup.every((kind) => kind === only.kind)
  return plain ? `${only.words[0]!.toUpperCase()}${only.words.slice(1)}` : said.map((kind) => `${kind.label}: ${kind.words}`).join(". ")
}
