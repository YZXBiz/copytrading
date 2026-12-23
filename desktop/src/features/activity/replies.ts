import type { DestinationActivity, OrderActivity, SourceActivity } from "../../../shared/contract"
import { money } from "@/lib/format"
import { dollars, isCoin } from "@/lib/quantity"
import { duration, filledUsd, num } from "./amounts"
import { type Result, cardOutcome, isOwnerEntry, isOwnerSale, shownOrders, wasTrimmed } from "./outcome"
import { portion } from "./reading"

// What each account answered to a post, as a sentence and the figures under it.

export interface Reply {
  account: string
  live: boolean
  /** "4 seconds later"; null when no time is on record. */
  when: string | null
  lines: { text: string; under: string; failed: boolean }[]
}

/** 5.53, 0.0412, 1,204: enough digits to know the amount. */
export const count = (shares: number) => shares.toLocaleString("en-US", { maximumFractionDigits: shares < 1 ? 4 : 2 })

/** How much of a position a buy was meant to be, when the post said: "a sixth of a full position". */
function part(order: OrderActivity, post: SourceActivity): string {
  const call = post.instructions[order.instruction_index]
  if (order.side === "sell" || !call?.fraction || call.action !== "buy") return ""
  return Number(call.fraction) === 1 ? ", a full position" : `, ${portion(call.fraction)} of a full position`
}

/** A filled order in one sentence: "Bought 5.53 SOXL at $45.79." with "$253.22, a sixth of a full position." under it. */
function filledLine(order: OrderActivity, post: SourceActivity, result: Result): { text: string; under: string } {
  const sold = order.side === "sell"
  const byOwner = isOwnerSale(order) || isOwnerEntry(order)
  const verb = byOwner ? (sold ? "You sold" : "You bought") : sold ? "Sold" : "Bought"
  const under = [`${money(filledUsd(order))}${part(order, post)}.`]
  if (wasTrimmed(order)) under.push(`The call asked for ${dollars(order.requested_usd)}; your limits left room for ${dollars(order.budget_usd)}.`)
  if (result.note) under.push(result.note)
  return { text: `${verb} ${count(num(order.filled_quantity) ?? 0)} ${order.symbol} at ${money(order.average_fill_price)}.`, under: under.join(" ") }
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
const closed = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`)

/** The facts of a result as one sentence: "Your limit $45.80, market $46.10, waited 25 seconds." */
const factsLine = (result: Result) => (result.facts.length === 0 ? "" : closed(result.facts.map((f, i) => `${i === 0 ? f.label : lower(f.label)} ${lower(f.value)}`).join(", ")))

/** When the account was done with the post: its order filled or ended, else its last step, else when the post reached it. */
function answeredAt(d: DestinationActivity, post: SourceActivity): number | null {
  const first = shownOrders(d)[0]
  const steps = d.timeline ?? []
  const done = first && steps.findLast((s) => s.client_id === first.client_id)
  const at = done?.at ?? first?.ended_at ?? first?.submitted_at ?? first?.created_at ?? steps.at(-1)?.at ?? post.delivered_at ?? post.read_at
  return at ? Date.parse(at) : null
}

/** Every account's answer. An account that waits for the owner has not answered yet, so it is not among them. */
export function repliesTo(post: SourceActivity, now: Date, skipped: boolean): Reply[] {
  return cardOutcome(post, now, skipped).accounts.flatMap((account, i) => {
    const d = post.destinations[i]!
    const orders = shownOrders(d)
    // An account's results start with its orders, one each, in the same order.
    const lines = account.results.flatMap((result, n) => {
      const order = orders[n]
      if (!order && account.waits && result.tone === "caution") return []
      if (order?.status === "filled" && order.order_type !== "stop" && !isCoin(order.symbol)) return [{ ...filledLine(order, post, result), failed: false }]
      return [{ text: closed(result.headline), under: [factsLine(result), result.note ?? ""].filter(Boolean).join(" "), failed: result.tone === "critical" }]
    })
    if (lines.length === 0) return []
    const at = answeredAt(d, post)
    const seconds = at === null ? null : (at - Date.parse(post.source_at)) / 1000
    return [{ account: account.id, live: account.environment === "live", when: seconds === null || seconds < 0 ? null : `${duration(seconds)} later`, lines }]
  })
}
