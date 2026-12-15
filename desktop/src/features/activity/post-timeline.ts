import type { DestinationActivity, OrderActivity, SourceActivity } from "../../../shared/contract"
import { parseDec } from "@/features/account/decimal"
import { money } from "@/lib/format"
import { sharesText } from "@/lib/quantity"
import { reasonText } from "@/lib/reasons"
import { duration } from "./amounts"
import { cancelReason } from "./outcome"
import { headline } from "./reading"
import { stepTime } from "./time"

// One post's steps in order: the reader's, then each account's, each step with the time it happened. A wait long enough
// to matter says how long it was, so a 22-minute wait never looks like a 6-second one.

type Step = NonNullable<DestinationActivity["timeline"]>[number]

/** A step that moves no time of its own: it only marks a moment the next step starts from. */
const MARKERS = new Set(["received", "held"])
/** A wait this long or longer is said in words beside the step that ended it. */
const LONG_WAIT_S = 60

export interface StepRow {
  /** "6:31:07 AM" */
  at: string
  label: string
  /** "22 minutes later", after a long wait; null otherwise. */
  wait: string | null
  failed: boolean
}

export interface StepGroup {
  /** "reader", or the account's id. */
  id: string
  name: string
  steps: StepRow[]
}

const ms = (iso: string) => Date.parse(iso)
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** What a step says it did, in the words the rest of the post's detail uses. */
function stepLabel(step: Step, orders: OrderActivity[], sized: Map<string, Step>): { label: string; failed?: boolean } {
  const order = orders.find((o) => o.client_id === step.client_id)
  const symbol = order?.symbol ?? ""
  const stop = order?.order_type === "stop"
  const quantity = parseDec(step.quantity)
  const amount = quantity === null ? "" : sharesText(quantity, symbol)
  const price = step.price ?? sized.get(step.client_id ?? "")?.price ?? order?.stop_price ?? null
  const at = price === null ? "" : ` at ${money(price)}`
  const why = order ? capitalize(cancelReason(order)) : "Cancelled"
  switch (step.step) {
    case "sized": return { label: stop ? `Prepared a stop${at}` : `Sized the order: ${amount || "shares"}${at}` }
    case "skipped": return { label: `Skipped: ${reasonText(step.reason)}` }
    case "failed": return { label: `Did not go through: ${reasonText(step.reason)}`, failed: true }
    case "resumed": return { label: "Waited for you to resume copying" }
    case "sent": return { label: "Sent to Alpaca" }
    case "accepted": return { label: stop ? `Stop placed${at}` : "Alpaca accepted the order" }
    case "partially_filled": return { label: `${stop ? "Stop partly filled" : "Partly filled"}: ${amount}${at}` }
    case "filled": return { label: `${stop ? "Stop filled" : "Filled"}: ${amount}${at}` }
    case "cancel_requested": return { label: `Cancel requested: ${why.toLowerCase()}` }
    case "cancelled": return { label: `Cancelled: ${why.toLowerCase()}` }
    case "expired": return { label: "Expired: the trading day ended" }
    case "rejected": return { label: "Rejected by Alpaca", failed: true }
    default: return { label: capitalize(step.step.replace(/_/g, " ")) }
  }
}

/** A step at `to`, after the step before it at `from`. */
const row = (from: number, to: number, label: string, failed = false): StepRow => ({
  at: stepTime(new Date(to).toISOString()),
  label,
  wait: (to - from) / 1000 >= LONG_WAIT_S ? `${duration((to - from) / 1000)} later` : null,
  failed,
})

/** One account's steps, each against the step before it. */
function accountSteps(destination: DestinationActivity): StepRow[] {
  const steps = destination.timeline ?? []
  const orders = destination.orders ?? []
  const sized = new Map(steps.filter((s) => s.step === "sized" && s.client_id).map((s) => [s.client_id!, s]))
  const rows: StepRow[] = []
  let before = steps[0] ? ms(steps[0].at) : 0
  for (const step of steps) {
    const at = ms(step.at)
    if (!MARKERS.has(step.step)) {
      const { label, failed } = stepLabel(step, orders, sized)
      rows.push(row(before, at, label, failed))
    }
    before = at
  }
  return rows
}

/** The reader's steps, then each account's that has any. Null when no account step is on record. */
export function postSteps(post: SourceActivity, accountId: string | null = null): StepGroup[] | null {
  const accounts = post.destinations
    .filter((d) => accountId === null || d.account_id === accountId)
    .map((d): StepGroup => ({ id: d.account_id, name: d.account_id, steps: accountSteps(d) }))
    .filter((a) => a.steps.length > 0)
  if (accounts.length === 0) return null
  const received = ms(post.captured_at ?? post.source_at)
  const [readStart, readEnd] = [post.read_started_at ? ms(post.read_started_at) : null, post.read_at ? ms(post.read_at) : null]
  const reader: StepRow[] = []
  if (readStart !== null && readEnd !== null) {
    reader.push(row(received, received, "Received the post"))
    const call = post.reading && "summary" in post.reading && post.reading.summary ? post.reading.summary : headline(post)
    reader.push(row(received, readEnd, `Read as: ${call}`))
  }
  return [...(reader.length > 0 ? [{ id: "reader", name: "Reader", steps: reader }] : []), ...accounts]
}
