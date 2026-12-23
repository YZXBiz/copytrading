import type { AccountOverview, TradingStatus } from "../../../shared/contract"
import { reasonText } from "@/lib/reasons"

// Whether CopyTrading copies into one account, in the five words the owner sees (CopyingState.swift), with the
// line under it saying why it stopped, what it waits for, or what is wrong while it still copies.

export type CopyingWord = "copying" | "sellsOnly" | "paused" | "stopped" | "notStarted"

export interface CopyingState {
  word: CopyingWord
  /** Why it stopped, what it waits for, or a warning while it copies; null when there is nothing to add. */
  detail: string | null
  /** Whether the line under "Copying" is something wrong, or only says when it copies. */
  warns: boolean
}

export const COPYING_TITLE: Record<CopyingWord, string> = {
  copying: "Copying",
  sellsOnly: "Buys paused",
  paused: "Paused",
  stopped: "Stopped",
  notStarted: "Not started",
}

/** An account the engine could not open or keep: a problem, never the owner's choice. */
const UNHELD = new Set([
  "account_unavailable",
  "outside_open_orders",
  "broker_account_inactive",
  "account_in_use",
  "alpaca_account_shared",
  "record_unreadable",
  "two_account_records",
  "broker_keys_rejected",
  "broker_unreachable",
])

const state = (word: CopyingWord, detail: string | null = null, warns = true): CopyingState => ({ word, detail, warns })

export function accountCopying(account: AccountOverview, status: TradingStatus | null): CopyingState {
  const readiness = account.readiness ?? ""
  if (account.active_configuration !== true) return state("notStarted")
  if (UNHELD.has(readiness)) return state("stopped", reasonText(readiness))
  if (status?.state === "failed") return state("stopped", reasonText(status.error_code ?? "processing_unavailable"))
  if (status?.state === "paused" || status?.state === "pausing" || readiness === "processing_stopped") return state("paused")
  if (account.entry_permission === "paused") return state("sellsOnly", "You paused new buys; sells still go through")
  if (readiness === "manual_resume_required") return state("sellsOnly", "Waiting for you to resume buys after a restart")
  if (account.entry_permission !== "enabled") return state("notStarted")
  switch (readiness) {
    case "enabled":
    case "unavailable":
      return state("copying")
    case "enabled_waiting_for_session":
      return state("copying", "Copies once the market opens", false)
    case "enabled_coins_only":
      return state("copying", "Coins now, stocks once the market opens", false)
    case "recovery_pending":
      return state("copying", "Checking the account after a restart")
    default:
      return state("copying", reasonText(readiness))
  }
}

/** Whether something is wrong, so the line under the word is shown. */
export const isWarning = ({ word, detail, warns }: CopyingState) => word === "sellsOnly" || word === "stopped" || (word === "copying" && detail !== null && warns)

/** The badge tone of the copying word: green only while it copies cleanly, amber for what needs a look, red when it stopped. */
export const badgeTone = (s: CopyingState): "neutral" | "success" | "warning" | "danger" =>
  s.word === "stopped" ? "danger" : isWarning(s) ? "warning" : s.word === "copying" ? "success" : "neutral"

/** What the owner is told when an account stops on its own: which account, and what to do. */
export const stoppedTitle = (accountId: string) => `Copying into ${accountId} stopped`
export const STOPPED_BODY = "CopyTrading hit a problem it couldn't fix. Press Pause all, then Start copying, to reopen it."
/** Rejected keys are not fixed by starting again: the account needs new ones. */
export const KEYS_BODY = "Paste new API keys for this account in Connections, then start copying again."

/** What to do about an account that stopped, from its reason: new keys when Alpaca turned its keys down, else pause and start again. */
export const stoppedBody = (reason: string | null | undefined): string => (reason === "broker_keys_rejected" ? KEYS_BODY : STOPPED_BODY)

/** Whether copying itself runs, so an account's button resumes its buys rather than starting the saved setup. */
export const copyingRuns = (status: TradingStatus | null) => status?.state === "running" || status?.state === "degraded"

/**
 * Why the account's button cannot run, or null when it can. While copying is off, it starts the saved setup (every account is
 * outside it until then); while it runs, it resumes this account's buys, which needs the account in the running setup.
 */
export function resumeBlocked(account: AccountOverview, status: TradingStatus | null): string | null {
  if (copyingRuns(status) && account.active_configuration !== true) return "Save this account in Connections before copying into it."
  return null
}
