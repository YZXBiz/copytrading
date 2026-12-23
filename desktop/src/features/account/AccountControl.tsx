import { useState } from "react"
import type { AccountOverview, TradingStatus } from "../../../shared/contract"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import type { Loaded } from "@/lib/use-result"
import styles from "./account.module.css"
import { accountCopying, copyingRuns, isWarning, resumeBlocked } from "./copying"

type Status = Loaded<TradingStatus> & { retry: () => void }

/**
 * Whether CopyTrading copies into this account, and its one action. While copying runs it pauses or resumes this
 * account's buys (`control_account`; sells keep following the guru); while it is off, it starts the saved setup, as Start Copying does.
 */
export function useAccountControl(account: AccountOverview, status: Status, onChanged: () => void) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const current = status.status === "ready" ? status.data : null
  const state = accountCopying(account, current)
  const copying = state.word === "copying"
  const runs = copyingRuns(current)
  // Until the engine has said whether copying runs, the button has nothing true to say about why it is off.
  const blocked = copying || status.status !== "ready" ? null : resumeBlocked(account, current)

  async function control(action: "pause" | "resume") {
    setPending(true)
    setError(null)
    const result =
      action === "resume" && !runs
        ? await window.copytrading.act.startCopying()
        : await window.copytrading.act.controlAccount({
            command: { command_id: crypto.randomUUID(), account_id: account.account_id, action },
          })
    setPending(false)
    if (result.ok) onChanged()
    else if (!result.cancelled) setError(`${account.account_id}: ${result.error}`)
  }

  return { state, copying, runs, blocked, pending, error, status, control }
}

export type AccountControl = ReturnType<typeof useAccountControl>

/** The page's one primary action: Pause buys while this account copies, Resume buys while copying runs without it, else Start copying. */
export function ControlButton({ control }: { control: AccountControl }) {
  const { copying, runs, pending, blocked, status } = control
  return copying ? (
    <Tooltip content="No new buys in this account. Sells of what it holds still follow the guru." side="bottom">
      <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => control.control("pause")}>
        Pause buys
      </Button>
    </Tooltip>
  ) : (
    <Tooltip content={runs ? "Copy the guru's new buys into this account again." : "Start copying for every account in your saved setup."} side="bottom">
      <Button type="button" size="sm" loading={pending} disabled={blocked !== null || status.status !== "ready"} onClick={() => control.control("resume")}>
        {runs ? "Resume buys" : "Start copying"}
      </Button>
    </Tooltip>
  )
}

/** What to know about its state, why the button is off, a state that did not load, a command that failed, and that the limits were just saved. */
export function ControlNotes({ control, saved }: { control: AccountControl; saved: boolean }) {
  const { blocked, error, state, status } = control
  // Why it stopped is in the notice below, with what to do about it.
  const about = state.detail && state.word !== "stopped" && (isWarning(state) || !state.warns) ? `${state.detail}.` : null
  if (!about && !blocked && !error && !saved && status.status !== "error") return null
  return (
    <>
      {about && <p className={styles.note}>{about}</p>}
      {blocked && <p className={styles.note}>{blocked}</p>}
      {status.status === "error" && (
        <p role="alert" className={styles.noteDanger}>
          Whether copying runs did not load: {status.error}
          <Button type="button" size="sm" variant="secondary" onClick={status.retry}>
            Try again
          </Button>
        </p>
      )}
      {error && (
        <p role="alert" className={styles.noteDanger}>
          {error}
        </p>
      )}
      {saved && (
        <span role="status">
          <Badge tone="success">Saved for the next order</Badge>
        </span>
      )}
    </>
  )
}
