import type { AgentProposal } from "../../../shared/contract"
import { isAssistant, summary } from "../../../shared/proposal-words"
import { joinAnd } from "../../../shared/start-failure"
import { dateTime } from "@/lib/format"
import { stoppedBody, stoppedTitle } from "@/features/account/copying"
import { type WaitingCall, meaningOf, whyWaits } from "@/features/account/waiting"
import type { Fill } from "./watch"

// The words of each macOS notification, as FillNotifications.swift, AgentRequestNotifications.swift,
// CopyingStoppedNotification.swift and AccountStoppedText.swift say them.

export interface Note {
  /** The same id replaces the note it names; a different one adds another. */
  id: string
  title: string
  body: string
  /** Notes with one thread group together. */
  thread: string
  /** Where clicking it opens the window, as a route hash. */
  route?: string
  /** An order that filled: the open window shows it as a toast. */
  fill?: boolean
}

const isCoin = (symbol: string) => symbol.includes("/")
const isOne = (n: number) => Math.abs(n - 1) < 0.01

const group = (n: number, digits: number) => n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits })

/** Humanize.sharesOf: "2.985 shares", "1 share", "≈1 share" for a rounded count, or a coin's count alone. */
export function sharesOf(value: string, symbol: string): string {
  const n = Number(value)
  if (isCoin(symbol)) return group(n, 9)
  const whole = Math.round(n)
  const shown = Math.abs(n - whole) >= 0.01 ? Math.round(n * 1000) / 1000 : whole
  const text = `${shown === n ? "" : "≈"}${group(shown, 3)}`
  return `${text} ${isOne(n) ? "share" : "shares"}`
}

const usd = (value: string) => Number(value).toLocaleString("en-US", { style: "currency", currency: "USD" })

/** "Buying 9.804 shares of GFS at up to $51.00": an order that just went to the broker. */
function sentTitle(fill: Fill): string {
  const [shares, stock, sell] = [sharesOf(fill.shares, fill.symbol), fill.symbol, fill.side === "sell"]
  if (fill.price === null) return `${sell ? "Selling" : "Buying"} ${shares} of ${stock}`
  return sell ? `Selling ${shares} of ${stock} at ${usd(fill.price)} or more` : `Buying ${shares} of ${stock} at up to ${usd(fill.price)}`
}

/** "Bought 9.804 shares of GFS at $48.49": an order that filled. */
function filledTitle(fill: Fill): string {
  const [shares, stock, sell] = [sharesOf(fill.shares, fill.symbol), fill.symbol, fill.side === "sell"]
  if (fill.price === null) return `${sell ? "Sold" : "Bought"} ${shares} of ${stock}`
  return `${sell ? "Sold" : "Bought"} ${shares} of ${stock} at ${usd(fill.price)}`
}

/** "From Zhao's post · paper", "Your sale · paper", or "Into paper". */
export function origin(fill: Fill, guruName: (id: string) => string | null): string {
  if (fill.byOwner) return `Your sale · ${fill.accountId}`
  const name = fill.guruId ? guruName(fill.guruId) : null
  return name ? `From ${name}'s post · ${fill.accountId}` : `Into ${fill.accountId}`
}

export function fillNotes(news: { sent: Fill[]; filled: Fill[] }, guruName: (id: string) => string | null): Note[] {
  const note = (fill: Fill, kind: "sent" | "fill", title: string): Note => ({
    id: `${kind}-${fill.clientId}`,
    title,
    body: origin(fill, guruName),
    thread: fill.accountId,
    route: `#/accounts/${encodeURIComponent(fill.accountId)}`,
    ...(kind === "fill" && { fill: true }),
  })
  return [...news.sent.map((f) => note(f, "sent", sentTitle(f))), ...news.filled.map((f) => note(f, "fill", filledTitle(f)))]
}

/** An agent's request is waiting. The assistant's own are not announced: the owner is already looking. */
export function agentRequestNote(proposal: AgentProposal): Note | null {
  if (isAssistant(proposal.requested_by.path)) return null
  return { id: `agent-${proposal.proposal_id}`, title: "An agent is asking for approval", body: summary(proposal), thread: "agent-requests", route: "#/settings/agents" }
}

/**
 * Copying was on, the app restarted (a quit, a crash or an update), and it is still off: which accounts, since when, and
 * why it did not start again when that is known. The same id replaces the earlier note, so reminders never stack.
 */
export function copyingPausedNote(why: string | null, since: string | null, accounts: string[]): Note {
  const into = accounts.length > 0 ? `Copying into ${joinAnd(accounts)}` : "Copying"
  const when = since ? ` since ${dateTime(since)}` : ""
  const cause = why ? `. CopyTrading restarted and could not start it again: ${why}` : ", when CopyTrading restarted."
  return {
    id: "copying-stopped",
    title: "Copying is paused",
    body: `${into} has been paused${when}${cause} Open CopyTrading and press Start copying.`,
    thread: "copying-stopped",
    route: accounts[0] ? `#/accounts/${encodeURIComponent(accounts[0])}` : "#/accounts",
  }
}

export const accountStoppedNote = (accountId: string, unique: string, reason: string | null = null): Note => ({
  id: `stopped-${accountId}-${unique}`,
  title: stoppedTitle(accountId),
  body: stoppedBody(reason),
  thread: "account-stopped",
  route: `#/accounts/${encodeURIComponent(accountId)}`,
})

/** A guru's call started waiting for the owner: what it asks for, and why it waits, in the account page's words. */
export function waitingCallNote(call: WaitingCall, guruName: (id: string) => string | null): Note {
  const name = call.source.guru_id ? guruName(call.source.guru_id) : null
  const account = call.accountIds[0]
  const why = whyWaits(call, account)?.headline ?? "Waiting for you"
  return {
    id: `waiting-${call.source.source_id ?? call.source.sequence}`,
    title: name ? `${name}'s call is waiting for you` : "A call is waiting for you",
    body: `${meaningOf(call)} · ${why}`,
    thread: "waiting",
    route: `#/accounts/${encodeURIComponent(account)}`,
  }
}
