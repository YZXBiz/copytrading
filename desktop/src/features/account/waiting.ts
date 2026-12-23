import type { SourceActivity, SourceInstruction } from "../../../shared/contract"
import { HELD_FOR_OWNER, isOpenCall, waitingWhy } from "@/features/activity/outcome"
import { portion } from "@/features/activity/reading"

// The call a post holds for the owner (WaitingCall.swift): what Copy places, and which answer it asks for. Whether a
// post still waits, and until when, is decided once, in `features/activity` (`isOpenCall`, `endOfTradingDay`), so the
// list, the pane and the menu bar can never disagree; the owner's own skip is the one thing only this page knows.

export interface WaitingCall {
  source: SourceActivity
  /** The accounts waiting on it. */
  accountIds: string[]
  /** What Copy places: the calls the reader suggests, or the calls an account held back. */
  calls: SourceInstruction[]
  /** Every account waits only because it asked to approve each order, so the owner approves rather than copies. */
  awaitsApproval: boolean
}

/**
 * The calls a post suggests. A sell that gives no size ("trim a little") is not among the engine's own, since there is nothing to copy
 * until someone says how much: it comes without a share, for the owner to pick one.
 */
export function suggestedCalls({ suggested, reading }: SourceActivity): SourceInstruction[] {
  if (suggested?.length) return suggested
  const read = reading && "calls" in reading ? reading.calls : []
  const sells = read.flatMap((c): SourceInstruction[] =>
    c.action === "sell" && c.share.kind === "not_given"
      ? [{ action: "reduce", symbol: c.stock.ticker, price: c.price.kind === "exact" ? c.price.value : c.price.kind === "range" ? c.price.high : null, entry_price: c.sell_from.kind === "lot" ? c.sell_from.buy_price : null, fraction: null }]
      : [],
  )
  return sells.length === read.length ? sells : []
}

/** The waiting call in a post, or null when no account waits on it. */
export function waitingCall(source: SourceActivity): WaitingCall | null {
  const accounts: string[] = []
  const held = new Set<number>()
  let onlyApprovals = true
  for (const destination of source.destinations) {
    const parts = destination.instruction_outcomes.flatMap((o, i) => (HELD_FOR_OWNER.has(o) ? [i] : []))
    const review = destination.status === "review_required"
    if (review || parts.length) {
      accounts.push(destination.account_id)
      if (review || parts.some((i) => destination.instruction_outcomes[i] !== "approval_required")) onlyApprovals = false
    }
    if (review) source.instructions.forEach((_, i) => held.add(i))
    parts.forEach((i) => held.add(i))
  }
  if (!accounts.length) return null
  const asked = suggestedCalls(source)
  return {
    source,
    accountIds: accounts.sort(),
    calls: asked.length ? asked : source.instructions.filter((_, i) => held.has(i)),
    awaitsApproval: onlyApprovals,
  }
}

/** Why the call waits at this account, in the pane's words: the line, and the sentence under it when there is one. */
export function whyWaits(call: WaitingCall, accountId: string): { headline: string; note?: string } | null {
  const destination = call.source.destinations.find((d) => d.account_id === accountId)
  return destination ? waitingWhy(destination, call.source) : null
}

/** The call a post holds for the owner right now, or null: still open by `isOpenCall`, and not skipped here. */
export const openCall = (source: SourceActivity, { skipped, now }: { skipped: boolean; now: Date }): WaitingCall | null =>
  skipped || !isOpenCall(source, now) ? null : waitingCall(source)

/** What a call asks for, without its price: "Buy SOXL", "Sell 10% of IREN", "Sell all RIOT", "Sell some of SOXL" when it gives no size. */
export function callTitle(call: SourceInstruction): string {
  if (call.action === "buy") return `Buy ${call.symbol}`
  if (call.action === "close" || Number(call.fraction) === 1) return `Sell all ${call.symbol}`
  return call.fraction ? `Sell ${portion(call.fraction)} of ${call.symbol}` : `Sell some of ${call.symbol}`
}

/** What a waiting call asks for, in one line with its price: its first call and how many more follow, or that the owner enters the trade. */
export function meaningOf({ calls: [first, ...rest] }: WaitingCall): string {
  if (!first) return "Enter the trade yourself"
  return callTitle(first) + (first.price ? ` at $${Number(first.price).toFixed(2)}` : "") + (rest.length > 0 ? ` and ${rest.length} more` : "")
}

/** The button's word: enter the trade yourself, approve what the account held, or copy what the post called. */
export const copyLabel = (call: WaitingCall): string => (call.calls.length === 0 ? "Enter trade" : call.awaitsApproval ? "Approve" : "Copy")
