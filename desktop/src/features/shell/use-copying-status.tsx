import { useEffect, useState, useSyncExternalStore } from "react"
import type { RailStatus } from "@/components/arc/blocks/sidebar-rail/sidebar-rail"
import type { AccountOverview, EngineState, TradingStatus } from "../../../shared/contract"
import { COPYING_STATES, type Tone } from "../../../shared/copying-state"
import { joinAnd } from "../../../shared/start-failure"
import { accountCopying } from "@/features/account/copying"
import { ago, dateTime } from "@/lib/format"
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
    void load()
    const timer = setInterval(load, POLL_MS)
    return () => {
      current = false
      clearInterval(timer)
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

/** The sidebar's status line (the engine starting or stopped, with why, else whether copying is on), and the reading behind it for the banner and Pause all. */
export function useCopyingStatus(engine: EngineState, accounts: AccountOverview[]): { rail: RailStatus; status: TradingStatus | null; reload: () => void } {
  const { read, now, reload } = useCopyingRead(engine.state === "running")
  // Not visibilityState: the page counts as visible behind other windows, and the pulse redraws the window for every frame.
  const focused = useSyncExternalStore(subscribeFocus, () => document.hasFocus())

  let text: string
  // How fresh the reading is, set apart on a second line.
  let note: string | undefined
  let tone: DotTone
  let title: string | undefined
  // Whether the text is the engine's reason or a problem, which runs to a sentence.
  let sentence = false
  if (engine.state === "starting") {
    text = "Engine starting"
    tone = "warning"
  } else if (engine.state === "stopped") {
    text = `Engine stopped: ${engine.reason}`
    tone = "destructive"
    title = text
    sentence = true
  } else if (!read) {
    text = "Checking the engine"
    tone = "checking"
  } else if ("error" in read) {
    text = "Engine not reachable"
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
    // Off: the folded rail shows only the dot, so its tip and spoken name say so in a sentence.
    title = read.status.state === "paused" ? "Copying is paused" : problem
    // Off: since when, not how fresh the reading is. "just now" under "Paused" reads as "stopped just now".
    const offSince = read.status.state === "paused" ? read.status.last_copying_at : undefined
    if (offSince) note = `since ${dateTime(offSince)}`
    else if (!problem && read.status.state !== "paused") note = ago(read.at, now)
  }

  // The dot pulses only while copying runs and the window is in front; otherwise it is a still dot.
  const live = focused && engine.state === "running" && read !== null && !("error" in read) && read.status.state === "running"
  const status = engine.state === "running" && read !== null && !("error" in read) ? read.status : null
  return { rail: { marker: <span className={styles.dot} data-tone={tone} data-live={live || undefined} />, text, note, title, sentence }, status, reload }
}
