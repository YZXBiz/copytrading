import { BEHAVIORS, POSITION_LIMITS, TIMING_LIMITS } from "../src/features/account/limits"
import type { AgentProposal, TradingEnvironment } from "./contract"

// What an agent or the assistant asked for, in plain words (AgentProposal+Display.swift, AgentCallerName.swift).
// Shared because the page lists these and main announces them with the same words.

/** "broker_state_mismatch" → "Broker state mismatch"; nothing → a dash. */
export function humanCode(raw: string | null | undefined): string {
  if (!raw) return "—"
  const spaced = raw.replaceAll("_", " ").replaceAll("-", " ")
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export const ASSISTANT = "CopyTrading Assistant"
export const isAssistant = (path: string | null): boolean => path === ASSISTANT

// The Edit limits sheet's names, so a request, a dialog and the account page name a limit as the sheet does.
const LIMIT_TITLES: Record<string, string> = {
  ...Object.fromEntries([...POSITION_LIMITS, ...TIMING_LIMITS, ...BEHAVIORS].map((f) => [f.key, f.title])),
  poll_seconds: "Check for posts every (seconds)",
}
const DOLLAR_LIMITS = new Set(["max_order_usd", "max_symbol_usd", "max_total_usd", "daily_loss_cap_usd"])

export const limitTitle = (field: string): string => LIMIT_TITLES[field] ?? humanCode(field)

/** "$1,500", "$12.50"; whole dollars drop their cents. */
function dollars(value: string): string {
  const n = Number(value)
  if (value.trim() === "" || !Number.isFinite(n)) return "—"
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
}

export function limitValue(field: string, value: string): string {
  if (value === "true") return "On"
  if (value === "false") return "Off"
  return DOLLAR_LIMITS.has(field) ? dollars(value) : value
}

/**
 * Whose money a request touches, as the order dialogs end: the account it names, or for a start every saved account.
 * Only accounts known to be paper read as paper; anything else is real money.
 */
export function moneyOf(proposal: AgentProposal, accounts: { id: string; environment: TradingEnvironment }[]): "Paper money" | "Real money" {
  const s = proposal.subject
  const environments =
    s.kind === "confirm_manual_order" ? [s.environment] : "account_id" in s ? [accounts.find((a) => a.id === s.account_id)?.environment] : accounts.map((a) => a.environment)
  return environments.length > 0 && environments.every((e) => e === "paper") ? "Paper money" : "Real money"
}

/** What approving would do, in plain words. */
export function summary(proposal: AgentProposal): string {
  const s = proposal.subject
  switch (s.kind) {
    case "resume_account":
      return `Resume buys in ${s.account_id}`
    case "set_recovery":
      return `In ${s.account_id}, after a restart: ${s.preference === "automatic" ? "Resume copying" : s.preference === "manual" ? "Wait for me" : humanCode(s.preference)}`
    case "start_processing":
      return "Start copying"
    case "apply_setup":
      return "Apply the setup, with live accounts"
    case "set_account_limits":
      return `In ${s.account_id}: ${s.changes.map((c) => `${limitTitle(c.field)} ${limitValue(c.field, c.value)}`).join(", ")}`
    case "confirm_manual_order": {
      const type = s.limit_price ? `limit ${dollars(s.limit_price)}` : humanCode(s.order_type).toLowerCase()
      return `${humanCode(s.side)} ${s.quantity} ${s.symbol}, ${type}, in ${s.account_id}`
    }
  }
}
