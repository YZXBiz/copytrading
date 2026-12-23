import type { AccountOverview, SourceActivity, TradingConfiguration } from "../../../shared/contract"
import { copiedBudget, decimal } from "@/features/connections/sizing"
import { DEC_ONE, parseDec } from "@/features/account/decimal"
import { type Draft, draftsFromCall } from "@/features/account/manual-draft"
import type { WaitingCall } from "@/features/account/waiting"
import { money } from "@/lib/format"
import { dollars, isCoin } from "@/lib/quantity"
import { num } from "./amounts"
import { portion } from "./reading"
import { count } from "./replies"

// Answering a waiting call in the pane: how much to sell, and a button that says exactly what it does. What goes out is the
// engine's own plan, which the owner confirms; the words here are worked out by the engine's rules (ADR-0010), and say no figure
// where only the engine can know it.

/** How much of what is held a sell can take, when the owner chooses. */
const PARTS = ["0.1", "0.25", "0.5", "1"]
const partLabel = (part: string) => (part === "1" ? "All" : part === "0.5" ? "Half" : `${Math.round(Number(part) * 100)}%`)

/** The one trade a call asks for, ready to answer; null when it asks for several or none, which the full sheet handles. */
export const answerDraft = (call: WaitingCall): Draft | null => (call.calls.length === 1 ? draftsFromCall(call)[0]! : null)

/** The parts to choose from: the four usual ones, and the guru's own (`draft` as the call gave it) when it is none of them. A buy has none. */
export function answerParts(draft: Draft): { value: string; label: string }[] {
  if (!draft.isSell) return []
  const own = num(draft.fraction)
  const usual = PARTS.map((value) => ({ value, label: partLabel(value) }))
  if (own === null || PARTS.some((p) => Number(p) === own)) return usual
  const said = portion(draft.fraction)
  return [{ value: draft.fraction, label: `${said.charAt(0).toUpperCase()}${said.slice(1)}` }, ...usual]
}

/** Which part is chosen, by its amount: "0.10" from a post is the "0.1" on the control. */
export const chosenPart = (draft: Draft, parts: { value: string }[]): string => parts.find((p) => num(p.value) === num(draft.fraction))?.value ?? ""

const ofOriginal = (draft: Draft) => draft.exitBasis === "original_position" && num(draft.fraction) !== 1

/**
 * The shares a sell takes from one account, as the engine counts them: from this guru's buys posted no later than the sell, at the
 * price it names if it names one. Null when it can't be known here: nothing held, or a share of what was first bought.
 */
export function sharesToSell(draft: Draft, account: AccountOverview | undefined, post: SourceActivity): number | null {
  const part = num(draft.fraction)
  if (!draft.isSell || part === null || ofOriginal(draft)) return null
  const named = parseDec(draft.entryPrice)
  const held = (account?.positions.find((p) => p.symbol === draft.symbol)?.lots ?? [])
    .filter((lot) => lot.guru_id === post.guru_id)
    .flatMap((lot) => lot.buys ?? [])
    .filter((buy) => buy.posted_at !== null && Date.parse(buy.posted_at) <= Date.parse(post.source_at) && (named === null || parseDec(buy.guru_price) === named))
    .reduce((sum, buy) => sum + (num(buy.remaining_qty) ?? 0), 0)
  return held <= 0 ? null : held * part
}

/**
 * What a buy spends in one account: what the call asks of the full position this guru has there, or the largest single buy when it gives
 * no size, never more than that buy. `about` when the room left under the account's limits cuts it, since that moves with prices.
 */
export function buyAmount(draft: Draft, account: AccountOverview | undefined, post: SourceActivity, config: TradingConfiguration | null): { usd: number; about: boolean } | null {
  const id = account?.account_id
  const policy = config?.accounts.find((a) => a.id === id)?.policy
  const full = config?.routes.filter((r) => r.guru_id === post.guru_id).flatMap((r) => r.connections).find((c) => c.account_id === id)?.full_position_usd
  const invested = num(account?.total_exposure_usd)
  if (!policy || !full || invested === null) return null
  const part = parseDec(draft.fraction)
  const asked = copiedBudget(full, draft.usdAmount === "" && part !== null ? { numerator: part, denominator: DEC_ONE } : null, draft.usdAmount || policy.max_order_usd)
  if (asked === null) return null
  const position = account?.positions.find((p) => p.symbol === draft.symbol)
  const held = (num(position?.owned_qty) ?? 0) * Math.max(num(position?.avg_entry_price) ?? 0, num(position?.current_price) ?? 0)
  const usd = Math.min(Number(decimal(asked)), Number(policy.max_order_usd))
  const room = Math.floor(Math.min(Number(policy.max_symbol_usd) - held, Number(policy.max_total_usd) - invested) * 100) / 100
  if (room >= usd) return { usd, about: false }
  return room < 1 ? null : { usd: room, about: true }
}

/** What the button does, in the words of the order: "Sell 0.94 shares at $41.20", "Sell 5 of the $8.10 shares at $9.00", "Buy $253.33 of SOXL at $45.80". */
export function answerLabel(draft: Draft, accounts: AccountOverview[], { post, config, now }: { post: SourceActivity; config: TradingConfiguration | null; now: number | null }): string {
  if (draft.isSell && num(draft.fraction) === null) return "Pick how much"
  const at = draft.price.trim() === "" || draft.priceChoice === "market" ? "" : ` at ${money(draft.price)}`
  const where = accounts.length > 1 ? ` in ${accounts.length} accounts` : ""
  if (draft.isSell) {
    const named = draft.entryPrice === "" ? "" : `${money(draft.entryPrice)} `
    const each = accounts.map((a) => sharesToSell(draft, a, post))
    // No account read yet, or one whose shares are not known: the part, never a count of shares.
    const shares = each.length === 0 || each.some((n) => n === null) ? null : each.reduce<number>((sum, n) => sum + n!, 0)
    const worth = at || now === null || shares === null ? at : `, about ${money(shares * now)}`
    if (shares === null || isCoin(draft.symbol) || count(shares) === "0") {
      const from = named || ofOriginal(draft) ? `the ${ofOriginal(draft) ? "original " : ""}${named}${draft.symbol} buy` : draft.symbol
      return `Sell ${portion(draft.fraction)} of ${from}${worth}${where}`
    }
    return `Sell ${count(shares)} ${named ? `of the ${named}shares` : count(shares) === "1" ? "share" : "shares"}${worth}${where}`
  }
  const spend = accounts.length === 1 ? buyAmount(draft, accounts[0], post, config) : null
  return `Buy ${spend === null ? "" : `${spend.about ? "about " : ""}${dollars(String(spend.usd))} of `}${draft.symbol}${at}${where}`
}
