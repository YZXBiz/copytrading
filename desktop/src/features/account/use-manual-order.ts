import { useState } from "react"
import type { ManualCorrectionOutcome, ManualInstruction, ManualOrderPreview } from "../../../shared/contract"
import { type Outcome, hasSent, isReady } from "./manual-preview"
import { refusalLine } from "@/lib/reasons"

/** One drafted trade checked in one account, and the id its order goes out under, kept so a retry never places it twice. */
export interface Check {
  previewId: string
  commandId: string
  accountId: string
  index: number
  preview: ManualOrderPreview | null
  error: string | null
}

/**
 * Confirmed orders whose answer never came, by post. They may have gone out, so wherever the owner tries again these same ones are sent:
 * the engine takes each id once.
 */
const lost = new Map<string, Check[]>()
export const UNSETTLED = "It may have gone out. Pressing again sends the same order, never a second one."

/**
 * The one way an order the owner sends by hand is placed (ADR-0007), from the sheet and from the pane alike: saved as a correction,
 * previewed fresh in each account, then confirmed. The confirmation comes from the main process, built from the engine's own plan.
 */
export function useManualOrder(sourceId: string | undefined, reason: string) {
  const [correctionId, setCorrectionId] = useState<string | null>(null)
  const [saved, setSaved] = useState<ManualCorrectionOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checks, setChecks] = useState<Check[]>(() => lost.get(sourceId ?? "") ?? [])
  const [checking, setChecking] = useState(false)
  const [sending, setSending] = useState(false)
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const ready = checks.filter((c) => isReady(c.preview) && !outcomes[c.commandId])

  /** Saves what the post should do and asks each account what it would place. Returns the orders that can go. */
  async function check(instructions: ManualInstruction[], accountIds: string[]): Promise<Check[]> {
    const id = crypto.randomUUID()
    setCorrectionId(id)
    setChecking(true)
    setError(null)
    const result = await window.copytrading.act.saveManualCorrection({
      correction: { correction_id: id, source_id: sourceId!, selected_account_ids: accountIds, actor: "owner", reason, instructions },
    })
    if (!result.ok) {
      setError(refusalLine(result.error))
      setChecking(false)
      return []
    }
    setSaved(result.value)
    // Saved: go straight on to what the order would be, fresh in each account that recorded the call.
    const entries = result.value.accounts
      .filter((a) => a.status === "recorded")
      .flatMap((a) => instructions.map((_, index) => ({ previewId: crypto.randomUUID(), commandId: crypto.randomUUID(), accountId: a.account_id, index })))
    setChecks(entries.map((e) => ({ ...e, preview: null, error: null })))
    const done = await Promise.all(
      entries.map(async (entry): Promise<Check> => {
        const preview = await window.copytrading.read.previewManualOrder({
          preview: { preview_id: entry.previewId, account_id: entry.accountId, correction_id: id, instruction_index: entry.index },
        })
        return { ...entry, preview: preview.ok ? preview.value : null, error: preview.ok ? null : refusalLine(preview.error) }
      }),
    )
    setChecks(done)
    setChecking(false)
    return done.filter((c) => isReady(c.preview))
  }

  /**
   * Asks the owner to confirm the engine's plans, then sends them. "unknown" when the engine's answer never came: the orders may have gone
   * out, so another try must send these same ones, whose ids the engine takes once.
   */
  async function place(orders: Check[] = ready): Promise<"sent" | "refused" | "cancelled" | "unknown"> {
    setSending(true)
    setError(null)
    const result = await window.copytrading.act.confirmManualOrders({
      commands: orders.map((c) => ({ command_id: c.commandId, preview_id: c.previewId, account_id: c.accountId, actor: "owner" })),
    })
    setSending(false)
    if (result.ok) {
      lost.delete(sourceId!)
      const came = Object.fromEntries(result.value.outcomes.map((x) => [x.command_id, { result: x.result, error: x.error }]))
      setOutcomes((o) => ({ ...o, ...came }))
      return hasSent(Object.values(came)) ? "sent" : "refused"
    }
    if (result.cancelled) return "cancelled"
    lost.set(sourceId!, orders)
    setError(refusalLine(result.error))
    return "unknown"
  }

  /** Unlocks the choices for another try under a new correction, after the engine refused or the owner cancelled. */
  function reset() {
    setCorrectionId(null)
    setSaved(null)
    setChecks([])
    setError(null)
  }

  return { started: correctionId !== null || checks.length > 0, unsettled: lost.has(sourceId ?? ""), saved, error, checks, checking, sending, outcomes, ready, sent: hasSent(Object.values(outcomes)), check, place, reset }
}
