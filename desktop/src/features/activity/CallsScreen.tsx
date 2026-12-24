import { useEffect, useMemo, useRef } from "react"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import { Glyph } from "@/components/desk/Glyph"
import { Nothing } from "@/components/desk/Nothing"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { navigate } from "@/features/shell/route"
import { useKeys } from "@/lib/use-keys"
import { CallLines } from "./CallLines"
import { CALL_TABS, type CallTab } from "./call-rows"
import styles from "./calls.module.css"
import { useCalls } from "./calls-store"
import { OlderCalls } from "./OlderCalls"
import { RegionNote } from "@/features/account/RegionNote"

const NOTHING: Record<CallTab, [string, string]> = {
  all: ["No calls yet", "Posts from the gurus you copy show up here as they come in."],
  waiting: ["Nothing is waiting for you", "A call that needs your answer shows up here on its own."],
  copied: ["Nothing copied yet", "A call shows up here once an account buys or sells on it."],
  missed: ["Nothing missed", "A call that placed nothing shows up here, with the reason."],
  talk: ["No market talk", "Posts with nothing to trade show up here."],
}

/** J and K, or the arrows, walk the lines on screen and open each in the pane. While the Assistant is open the arrows scroll its conversation. */
export function useWalk() {
  const { selected, open } = useCalls()
  const { open: asking } = useAssistantPanel()
  const walk = (step: number) => () => {
    const lines = [...document.querySelectorAll<HTMLElement>("main [data-call]")]
    if (lines.length === 0) return
    const at = lines.findIndex((line) => line.dataset.call === String(selected?.id))
    const next = lines[at < 0 ? 0 : Math.max(0, Math.min(lines.length - 1, at + step))]!
    open(Number(next.dataset.call))
    next.scrollIntoView({ block: "nearest" })
  }
  useKeys({ j: walk(1), k: walk(-1), ArrowDown: asking ? undefined : walk(1), ArrowUp: asking ? undefined : walk(-1) })
}

/** Every call, newest first by day with the ones that wait on top; the tabs narrow them, and an account's page can narrow them to its own. */
export function CallsScreen() {
  const { posts, rows, waiting, tab, setTab, only, setOnly, accounts } = useCalls()
  useWalk()
  const mine = useMemo(() => (rows ?? []).filter((r) => only === null || r.accounts.includes(only)), [rows, only])
  const states = CALL_TABS.find((t) => t.value === tab)!.states
  const shown = useMemo(() => (states ? mine.filter((r) => states.includes(r.state)) : mine), [mine, states])
  const list = `${tab}:${only}`
  // Whose calls, and whether their money is real: the day totals under it leave that to this.
  const kind = accounts.find((a) => a.account_id === only)?.environment
  const money = kind === "live" ? "Live" : kind === "paper" ? "Paper" : null
  const box = useRef<HTMLDivElement>(null)
  // In braces: scrollTo returns a promise, which React would take for a cleanup.
  useEffect(() => {
    box.current?.scrollTo({ top: 0 })
  }, [list])

  const waits = waiting.filter((r) => mine.includes(r)).length
  const narrowed = tab !== "all" || only !== null
  const [title, note] = narrowed && tab === "all" ? ["No calls yet", `Calls copied into ${only} show up here.`] : NOTHING[tab]
  return (
    <>
      <div className={desk.bar} style={{ paddingLeft: 8 }}>
        <h1 className="sr-only">Calls</h1>
        <SegmentedControl
          className={desk.track}
          label="Show"
          value={tab}
          onValueChange={(value) => setTab(value as CallTab)}
          options={CALL_TABS.map(({ value, label }) => ({ value, label, accessory: value === "waiting" && waits > 0 ? <span className={desk.count}>{waits}</span> : undefined }))}
        />
        <span className={desk.space} />
        {only !== null && (
          <button type="button" className={`${desk.raised} ${styles.only}`} aria-label={`Only ${only}${money ? `, ${money}` : ""}. Show every account`} title={only} onClick={() => setOnly(null)}>
            <span>{only}</span>
            {money && <small>{money}</small>}
            <Glyph name="close" size={12} />
          </button>
        )}
      </div>
      <div className={desk.scroll} ref={box}>
        {posts.status === "error" ? (
          <div style={{ padding: "0 16px" }}>
            <RegionNote title="Calls did not load" message={posts.error} onRetry={posts.retry} />
          </div>
        ) : rows === null ? (
          <div style={{ padding: "8px 20px" }}>
            <Skeleton label="Loading calls" lines={8} />
          </div>
        ) : shown.length === 0 ? (
          <Nothing title={title} description={note} action={narrowed ? (
              <button
                type="button"
                className={desk.raised}
                onClick={() => {
                  setTab("all")
                  setOnly(null)
                }}
              >
                Show all calls
              </button>
            ) : (
              <button type="button" className={desk.raised} onClick={() => navigate("settings", "connections")}>
                Open Connections
              </button>
            )} />
        ) : (
          <CallLines rows={shown} account={only} list={list} />
        )}
        {rows !== null && <OlderCalls />}
      </div>
    </>
  )
}
