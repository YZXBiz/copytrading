import { useEffect, useMemo, useRef } from "react"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import { Nothing } from "@/components/desk/Nothing"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { navigate } from "@/features/shell/route"
import { useKeys } from "@/lib/use-keys"
import { CallLines } from "./CallLines"
import { CALL_TABS, type CallTab } from "./call-rows"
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

/** J and K, or the arrows, walk the lines on screen and open each in the pane. */
export function useWalk() {
  const { selected, select, setPane } = useCalls()
  const { setOpen: setAssistant } = useAssistantPanel()
  const walk = (step: number) => () => {
    const lines = [...document.querySelectorAll<HTMLElement>("main [data-call]")]
    if (lines.length === 0) return
    const at = lines.findIndex((line) => line.dataset.call === String(selected?.id))
    const next = lines[at < 0 ? 0 : Math.max(0, Math.min(lines.length - 1, at + step))]!
    select(Number(next.dataset.call))
    setPane(true)
    setAssistant(false)
    next.scrollIntoView({ block: "nearest" })
  }
  useKeys({ j: walk(1), k: walk(-1), ArrowDown: walk(1), ArrowUp: walk(-1) })
}

/** Every call, newest first by day with the ones that wait on top; the tabs and the list beside the page narrow them. */
export function CallsScreen() {
  const { posts, rows, waiting, tab, setTab, filter, setFilter } = useCalls()
  useWalk()
  const mine = useMemo(() => (rows ?? []).filter((r) => (filter.account === null || r.accounts.includes(filter.account)) && (filter.guru === null || r.guruId === filter.guru)), [rows, filter])
  const states = CALL_TABS.find((t) => t.value === tab)!.states
  const shown = useMemo(() => (states ? mine.filter((r) => states.includes(r.state)) : mine), [mine, states])
  const list = `${tab}:${filter.account}:${filter.guru}`
  const box = useRef<HTMLDivElement>(null)
  // In braces: scrollTo returns a promise, which React would take for a cleanup.
  useEffect(() => {
    box.current?.scrollTo({ top: 0 })
  }, [list])

  const waits = waiting.filter((r) => mine.includes(r)).length
  const narrowed = tab !== "all" || filter.account !== null || filter.guru !== null
  const [title, note] = narrowed && tab === "all" ? ["No calls here", "Nothing matches this account and guru."] : NOTHING[tab]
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
                  setFilter({ account: null, guru: null })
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
          <CallLines rows={shown} account={filter.account} list={list} />
        )}
        {rows !== null && <OlderCalls />}
      </div>
    </>
  )
}
