import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react"
import type { AccountOverview, EngineState, TradingStatus } from "../../../shared/contract"
import { COPYING_STATES, type Tone } from "../../../shared/copying-state"
import { joinAnd } from "../../../shared/start-failure"
import { accountCopying } from "@/features/account/copying"
import { ago, dateTime } from "@/lib/format"
import { onPhone } from "@/lib/from-main"
import { everyWhileVisible } from "@/lib/visible-interval"
import { copyingProblem } from "./copying-problem"
import styles from "./copying-status.module.css"

const POLL_MS = 10_000

type DotTone = Tone | "checking"

type Read = { status: TradingStatus; at: string } | { error: string } | null

/** Copying status, read from the engine every ten seconds once the engine is running. */
function useCopyingRead(running: boolean) {
  const [read, setRead] = useState<Read>(null)
  const [now, setNow] = useState(() => new Date())
  // Bumped to read again at once, after Start or Pause is pressed.
  const [turn, setTurn] = useState(0)

  useEffect(() => {
    if (!running) return
    let current = true
    const load = () =>
      window.copytrading.read.getStatus().then(
        (result) => {
          if (!current) return
          const at = new Date()
          setNow(at)
          setRead(result.ok ? { status: result.value, at: at.toISOString() } : { error: result.error })
        },
        () => current && setRead({ error: "The engine did not answer." }),
      )
    const stop = everyWhileVisible(() => void load(), POLL_MS)
    return () => {
      current = false
      stop()
    }
  }, [running, turn])

  return { read, now, reload: () => setTurn((n) => n + 1) }
}

function subscribeFocus(changed: () => void) {
  window.addEventListener("focus", changed)
  window.addEventListener("blur", changed)
  return () => {
    window.removeEventListener("focus", changed)
    window.removeEventListener("blur", changed)
  }
}

export interface CopyingStatus {
  dot: ReactNode
  /** "Copying", "Paused", "Engine stopped": a word or two. */
  text: string
  /** Since when, or how fresh the reading is. */
  note?: string
  /** The whole reason, when there is one. */
  title?: string
  status: TradingStatus | null
  reload: () => void
  /** The last reading failed: what is on screen is from before. */
  away: boolean
}

/** What the window's one status says (the engine starting or stopped, with why, else whether copying is on), and the reading behind it. */
export function useCopyingStatus(engine: EngineState, accounts: AccountOverview[]): CopyingStatus {
  const { read, now, reload } = useCopyingRead(engine.state === "running")
  // Not visibilityState: the page counts as visible behind other windows, where nobody sees the pulse.
  const focused = useSyncExternalStore(subscribeFocus, () => document.hasFocus())

  let text: string
  // How fresh the reading is, set apart on a second line.
  let note: string | undefined
  let tone: DotTone
  let title: string | undefined
  if (engine.state === "starting") {
    text = "Engine starting"
    tone = "warning"
  } else if (engine.state === "stopped") {
    text = "Engine stopped"
    tone = "destructive"
    title = `The engine stopped: ${engine.reason}`
  } else if (!read) {
    text = "Checking the engine"
    tone = "checking"
  } else if ("error" in read) {
    text = onPhone() ? "Mac not reachable" : "Engine not reachable"
    tone = "destructive"
    title = `${text}: ${read.error}`
  } else {
    // An account that stopped makes copying "with problems" here even when the engine still says it runs: never green then.
    const status = read.status
    const stopped = accounts.filter((a) => accountCopying(a, status).word === "stopped").map((a) => a.account_id)
    const shown = status.state === "running" && stopped.length > 0 ? "degraded" : status.state
    const state = COPYING_STATES[shown]
    tone = state.tone
    // With problems, the banner above the page says which; here the sentence is only the hover text.
    const problem = shown !== "degraded" ? undefined : status.state === "degraded" ? copyingProblem(status) : `${joinAnd(stopped)} stopped copying. Open the account to see what to do.`
    text = state.label
    title = problem
    // Off: since when, not how fresh the reading is. "just now" under "Paused" reads as "stopped just now".
    const offSince = read.status.state === "paused" ? read.status.last_copying_at : undefined
    if (offSince) note = `Paused since ${dateTime(offSince)}.`
    else if (!problem && read.status.state !== "paused") note = `Checked ${ago(read.at, now)}.`
  }

  // The dot pulses twice when copying starts or the window comes to the front, then stays still.
  const live = focused && engine.state === "running" && read !== null && !("error" in read) && read.status.state === "running"
  const status = engine.state === "running" && read !== null && !("error" in read) ? read.status : null
  return { dot: <span className={styles.dot} data-tone={tone} data-live={live || undefined} aria-hidden="true" />, text, note, title, status, away: read !== null && "error" in read, reload }
}

/** The one press that changes it: running, it pauses every account; paused, it starts copying. Main asks first either way. */
export function useCopyingSwitch(copying: CopyingStatus) {
  const [pending, setPending] = useState(false)
  const state = copying.status?.state
  const [on, off] = [state === "running" || state === "degraded", state === "paused" || state === "failed"]
  async function press() {
    setPending(true)
    const { act } = window.copytrading
    // Why a start failed is said by main, in the same dialog the menu bar uses.
    const result = await (on ? act.pauseTrading() : act.startCopying())
    setPending(false)
    copying.reload()
    return result
  }
  return { on, off, pending, press }
}
