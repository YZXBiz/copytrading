import type { AccountOverview } from "../../../shared/contract"
import { type Draft, draftFromCall } from "@/features/account/manual-draft"
import type { WaitingCall } from "@/features/account/waiting"
import { money } from "@/lib/format"
import { dollars } from "@/lib/quantity"
import { num } from "./amounts"
import { portion } from "./reading"
import { count } from "./replies"

// Answering a waiting call in the pane: how much to sell, and a button that says exactly what it does. What goes out is the
// engine's own plan, which the owner confirms; the words here are worked out from the same shares and prices.

/** How much of what is held a sell can take, when the owner chooses. */
const PARTS = ["0.1", "0.25", "0.5", "1"]
const partLabel = (part: string) => (part === "1" ? "All" : part === "0.5" ? "Half" : `${Math.round(Number(part) * 100)}%`)

/** The one trade a call asks for, ready to answer; null when it asks for several or none, which the full sheet handles. */
export const answerDraft = (call: WaitingCall): Draft | null => (call.calls.length === 1 ? draftFromCall(call.calls[0]!) : null)

/** The parts to choose from: the four usual ones, and the guru's own when it is none of them. A buy has none. */
export function answerParts(draft: Draft): { value: string; label: string }[] {
  if (!draft.isSell) return []
  const own = num(draft.fraction)
  const usual = PARTS.map((value) => ({ value, label: partLabel(value) }))
  if (own === null || PARTS.some((p) => Number(p) === own)) return usual
  const said = portion(draft.fraction)
  return [{ value: draft.fraction, label: `${said.charAt(0).toUpperCase()}${said.slice(1)}` }, ...usual]
}

/** Which part is chosen, by its amount: "0.10" from a post is the "0.1" on the control. */
export const chosenPart = (draft: Draft): string => answerParts(draft).find((p) => num(p.value) === num(draft.fraction))?.value ?? ""

/** The shares a sell takes from one account. Null when it names the buy it sells: only the engine knows how much of that is left. */
export function sharesToSell(draft: Draft, account: AccountOverview | undefined): number | null {
  const part = num(draft.fraction)
  if (!draft.isSell || part === null || draft.entryPrice !== "") return null
  const held = num(account?.positions.find((p) => p.symbol === draft.symbol)?.owned_qty)
  return held === null || held <= 0 ? null : held * part
}

/** What the button does, in the words of the order: "Sell 0.94 shares at $41.20", "Sell 0.94 shares, about $38.84", "Buy $253.33 of SOXL at $45.80". */
export function answerLabel(draft: Draft, accounts: AccountOverview[], fullPosition: number | null, now: number | null): string {
  if (draft.isSell && num(draft.fraction) === null) return "Pick how much"
  const at = draft.price.trim() === "" || draft.priceChoice === "market" ? "" : ` at ${money(draft.price)}`
  const where = accounts.length > 1 ? ` in ${accounts.length} accounts` : ""
  if (draft.isSell) {
    const each = accounts.map((a) => sharesToSell(draft, a))
    // No account read yet, or one whose holding is not known: the part, never a count of shares.
    if (each.length === 0 || each.some((n) => n === null)) return `Sell ${portion(draft.fraction)} of ${draft.symbol}${at}${where}`
    const shares = each.reduce<number>((sum, n) => sum + n!, 0)
    const worth = at || now === null ? at : `, about ${money(shares * now)}`
    return `Sell ${count(shares)} ${shares === 1 ? "share" : "shares"}${worth}${where}`
  }
  const share = draft.fraction === "" ? 1 : Number(draft.fraction)
  const spend = num(draft.usdAmount) ?? (accounts.length === 1 && fullPosition !== null ? Math.floor(fullPosition * share * 100) / 100 : null)
  return `Buy ${spend === null ? "" : `${dollars(String(spend))} of `}${draft.symbol}${at}${where}`
}
