import type { SourceActivity, TradingConfiguration } from "../../../shared/contract"
import type { CallState } from "@/components/desk/CallMark"
import { type WaitingCall, callTitle, openCall, suggestedCalls } from "@/features/account/waiting"
import { filledUsd, num } from "./amounts"
import { CARRIED_ON, isOwnerSale, orderOutcome, partOutcomes, shownOrders } from "./outcome"
import { bucketOf, dayKey } from "./post-bucket"
import { enteredByOwner, readableText } from "./reading"
import { dayLabel } from "./time"

// Every post as one line of the calls list: what became of it, in a few words, and what it came to.

export interface CallRow {
  post: SourceActivity
  id: number
  state: CallState
  /** "Bought SOXL", "Sell 10% of IREN", "Missed CRWV", "Market talk". */
  title: string
  /** The first stock it names, for its logo. */
  symbol: string | null
  /** The guru's own words on one line; empty for a picture. */
  said: string
  guruId: string | null
  /** The accounts it reached. */
  accounts: string[]
  /** What filled, per account. The owner's own later sales are theirs, not the call's. */
  filled: { account: string; live: boolean; usd: number }[]
  /** The call it holds for the owner, while it waits. */
  call: WaitingCall | null
}

/** The tabs over the list, and the states each keeps. */
export type CallTab = "all" | "waiting" | "copied" | "missed" | "talk"
export const CALL_TABS: { value: CallTab; label: string; states: CallState[] | null }[] = [
  { value: "all", label: "All", states: null },
  { value: "waiting", label: "Waiting", states: ["waiting"] },
  { value: "copied", label: "Copied", states: ["copied"] },
  { value: "missed", label: "Missed", states: ["missed", "skipped"] },
  { value: "talk", label: "Market talk", states: ["talk"] },
]

/** A trade still on its way: read, and every part is being worked on, with no order and no refusal yet. */
const onItsWay = (post: SourceActivity) =>
  post.decision === "trade" &&
  post.destinations.every((d) => shownOrders(d).length === 0 && !["review_required", "stale", "out_of_order", "ignored"].includes(d.status) && partOutcomes(d).every((o) => CARRIED_ON.has(o))) &&
  (post.destinations.length === 0 ? post.delivery_status !== "delivered" : post.destinations.some((d) => d.status !== "done"))

function stateOf(post: SourceActivity, now: Date, skipped: boolean, call: WaitingCall | null): CallState {
  if (call) return "waiting"
  switch (bucketOf(post, now, skipped)) {
    case "waiting": return "waiting"
    case "ignored": return "talk"
    case "traded": return "copied"
    case "skipped": return onItsWay(post) ? "reading" : skipped ? "skipped" : "missed"
    case null: return "reading"
  }
}

const more = (n: number) => (n > 0 ? ` +${n}` : "")

function titleOf(post: SourceActivity, state: CallState, symbol: string | null, call: WaitingCall | null): string {
  if (state === "talk") return "Market talk"
  if (state === "waiting") {
    const asked = call?.calls ?? []
    return asked[0] ? callTitle(asked[0]) + more(asked.length - 1) : symbol ? `Your call on ${symbol}` : "Your call"
  }
  if (state === "copied") {
    const orders = post.destinations.flatMap(shownOrders).filter((o) => !isOwnerSale(o))
    const done = orders.filter((o) => ["filled", "partly", "working", "stop"].includes(orderOutcome(o).kind))
    const first = done[0]!
    const others = new Set(done.filter((o) => o.symbol !== first.symbol).map((o) => o.symbol)).size
    const working = orderOutcome(first).kind === "working"
    const verb = first.order_type === "stop" ? (first.status === "filled" ? "Stopped out of" : "Stop on") : first.side === "sell" ? (working ? "Selling" : "Sold") : working ? "Buying" : "Bought"
    return `${verb} ${first.symbol}${more(others)}`
  }
  if (state === "reading") return post.instructions[0] ? callTitle(post.instructions[0]) : "Reading it"
  const what = state === "skipped" ? "Skipped" : "Missed"
  if (symbol && post.instructions.length === 0 && (post.stops?.length ?? 0) > 0) return `${what} a stop on ${symbol}`
  return symbol ? `${what} ${symbol}` : enteredByOwner(post) ? "Your own trade" : `${what} a call`
}

export function callRow(post: SourceActivity, now: Date, skipped: boolean, guru = ""): CallRow {
  const call = openCall(post, { skipped, now })
  const state = stateOf(post, now, skipped, call)
  const symbol = call?.calls[0]?.symbol ?? post.instructions[0]?.symbol ?? post.stops?.[0]?.symbol ?? post.destinations.flatMap((d) => d.orders ?? [])[0]?.symbol ?? null
  return {
    post,
    id: post.sequence,
    state,
    title: titleOf(post, state, symbol, call),
    symbol,
    said: readableText(post, guru),
    guruId: post.guru_id,
    accounts: post.destinations.map((d) => d.account_id),
    filled: post.destinations.flatMap((d) => {
      const usd = shownOrders(d).filter((o) => !isOwnerSale(o)).reduce((sum, o) => sum + (filledUsd(o) ?? 0), 0)
      return usd > 0 ? [{ account: d.account_id, live: d.environment === "live", usd }] : []
    }),
    call,
  }
}

/** What a line came to, in one account or in all of them. Real and paper money are never added together: with both, it is the real money. */
export function amountOf(row: CallRow, account: string | null): number | null {
  const mine = row.filled.filter((f) => account === null || f.account === account)
  const kept = mine.some((f) => f.live) ? mine.filter((f) => f.live) : mine
  return kept.length === 0 ? null : kept.reduce((sum, f) => sum + f.usd, 0)
}

export interface CallGroup {
  /** "waiting", or the day ("2026-12-23"). */
  key: string
  label: string
  rows: CallRow[]
}

/** The calls that wait first, whatever day they came, then the rest by day, newest first. */
export function groupCalls(rows: CallRow[], now: Date, zone: string | undefined): CallGroup[] {
  const waiting = rows.filter((r) => r.state === "waiting")
  const groups: CallGroup[] = waiting.length > 0 ? [{ key: "waiting", label: "Waiting for you", rows: waiting }] : []
  for (const row of rows) {
    if (row.state === "waiting") continue
    const key = dayKey(new Date(row.post.source_at), zone)
    const last = groups.at(-1)
    if (last?.key === key) last.rows.push(row)
    else groups.push({ key, label: dayLabel(row.post.source_at, now), rows: [row] })
  }
  return groups
}

/**
 * The posts of the channels the saved setup follows. The engine keeps every post it ever captured, so posts
 * from channels the setup no longer copies (old test runs) would otherwise count as this setup's activity.
 * With no saved setup there is nothing to follow, and every post is shown.
 */
export function followedPosts(posts: SourceActivity[], config: TradingConfiguration | null): SourceActivity[] {
  if (!config) return posts
  const followed = new Set(config.routes.map((r) => `${r.source}:${r.channel_id}`))
  return posts.filter((p) => followed.has(p.source_id?.split(":").slice(0, 2).join(":") ?? ""))
}

/** The price a call named: its first instruction's, else its stop's. Null when it named none. */
export const callPrice = (post: SourceActivity): { price: number; stop: boolean } | null => {
  const named = num((suggestedCalls(post)[0] ?? post.instructions[0])?.price)
  if (named !== null) return { price: named, stop: false }
  const stop = num(post.stops?.[0]?.stop_price)
  return stop === null ? null : { price: stop, stop: true }
}
