import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import type { AccountOverview, SourceActivity, TradingConfiguration, TradingStatus } from "../../../shared/contract"
import { sourceKey } from "@/features/account/skipped-calls"
import { useSkippedCalls } from "@/features/account/skipped-calls"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { type Guru, guruDirectory, guruName } from "@/features/gurus/model"
import { type Route, href } from "@/features/shell/route"
import { readClock } from "@/lib/clock"
import { type CallRow, type CallTab, callRow, followedPosts } from "./call-rows"
import { type Posts, usePosts } from "./use-posts"

// The gurus' posts, read once for the whole window: the list, the pane beside every page, the stock and guru pages and the search
// all show the same ones, so they never disagree and the engine is asked once.

/** A guard on reading back to one older post. */
const MAX_POSTS = 2000

interface Calls {
  posts: Posts
  config: TradingConfiguration | null
  /** Every post of the channels the setup follows, newest first; null until they are read. */
  rows: CallRow[] | null
  waiting: CallRow[]
  accounts: AccountOverview[]
  gurus: Guru[]
  nameOf: (guru: string | null) => string
  now: Date
  status: TradingStatus | null
  tab: CallTab
  setTab: (tab: CallTab) => void
  /** The one account Calls is narrowed to, or null for all of them. */
  only: string | null
  setOnly: (account: string | null) => void
  /** The call in the pane: the one chosen, else the first that waits, else the newest that was a call. */
  selected: CallRow | null
  /** Shows a call beside the page, in the Assistant's place; null shows the one that needs the owner most. */
  open: (id: number | null) => void
  /** Whether the pane is open. The Assistant, while it is open, stands in front of it. */
  pane: boolean
  close: () => void
  /** Something was answered or placed: read the posts, the accounts and the copying state again. */
  changed: () => void
}

const CallsContext = createContext<Calls | null>(null)

export function useCalls(): Calls {
  const calls = useContext(CallsContext)
  if (!calls) throw new Error("useCalls needs the CallsProvider")
  return calls
}

/** The page's clock, a minute at a time: when a call stops waiting depends on it. */
function useMinute(): Date {
  const [now, setNow] = useState(readClock)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(readClock()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export function CallsProvider({ route, opens, accounts, config, ready, status, onChanged, children }: { route: Route; opens: boolean; accounts: AccountOverview[]; config: TradingConfiguration | null; ready: boolean; status: TradingStatus | null; onChanged: () => void; children: ReactNode }) {
  const posts = usePosts((before_seq, limit) => window.copytrading.read.getSourceActivity({ before_seq, limit }), `activity:${ready}`)
  const skipped = useSkippedCalls()
  const now = useMinute()
  const [tab, setTab] = useState<CallTab>("all")
  const [only, setOnly] = useState<string | null>(null)
  const [{ chosen, pane }, show] = useState<{ chosen: number | null; pane: boolean }>({ chosen: null, pane: false })
  const { setOpen: setAssistant } = useAssistantPanel()
  const open = useCallback(
    (id: number | null) => {
      show({ chosen: id, pane: true })
      setAssistant(false)
    },
    [setAssistant],
  )
  const close = useCallback(() => show((was) => ({ ...was, pane: false })), [])

  const items = posts.status === "ready" ? posts.items : null
  const gurus = useMemo(() => guruDirectory(config), [config])
  const nameOf = useCallback((id: string | null) => guruName(gurus, id), [gurus])
  const rowOf = useCallback((post: SourceActivity) => callRow(post, now, skipped?.has(sourceKey(post)) ?? false, nameOf(post.guru_id)), [now, skipped, nameOf])
  const rows = useMemo(() => (items && skipped ? followedPosts(items, config).map(rowOf) : null), [items, skipped, config, rowOf])
  const waiting = useMemo(() => (rows ?? []).filter((r) => r.state === "waiting"), [rows])

  const refresh = posts.status === "ready" ? posts.refresh : posts.status === "error" ? posts.retry : undefined
  const reread = useRef(refresh)
  reread.current = refresh

  // A link to one post (a notification, the menu bar, the search) opens it in the pane, then leaves the address at the list: J and K
  // move the choice without adding a step to Back, and the same link pressed again opens it again.
  useEffect(() => {
    if (route.screen !== "activity" || !route.id) return
    open(Number(route.id))
    // An alert can name a post this list has not read yet.
    reread.current?.()
    setTab("all")
    setOnly(null)
    window.history.replaceState(null, "", href("activity"))
  }, [route, open])

  // Narrowed to one account only while Calls is open: the next visit starts with all of them.
  useEffect(() => {
    if (route.screen !== "activity") setOnly(null)
  }, [route.screen])

  // A chosen post from a channel no longer followed still opens; one older than the pages read is read back to.
  const found = useMemo(() => {
    if (chosen === null) return null
    const row = rows?.find((r) => r.id === chosen)
    const post = row ? undefined : items?.find((p) => p.sequence === chosen)
    return row ?? (post ? rowOf(post) : null)
  }, [chosen, rows, items, rowOf])
  useEffect(() => {
    if (chosen === null || found || posts.status !== "ready" || !posts.hasOlder || posts.older !== "idle" || posts.items.length >= MAX_POSTS) return
    if ((posts.items.at(-1)?.sequence ?? 0) > chosen) posts.showOlder()
  }, [chosen, found, posts])

  // One chosen but not read yet shows nothing: another call must never stand in its place, with buttons that would answer it.
  const selected = chosen !== null ? found : (waiting[0] ?? rows?.find((r) => r.state !== "talk" && r.state !== "reading") ?? rows?.[0] ?? null)
  // A call that waits stays in the pane once shown: a newer one must never take its place under a finger about to press.
  useEffect(() => {
    if (chosen === null && selected?.state === "waiting") show((was) => ({ ...was, chosen: selected.id }))
  }, [chosen, selected])
  // Each call that starts to wait opens by itself, once, unless the open one still waits for its answer. On the iPhone a call has a page of its own.
  const met = useRef<Set<number> | null>(null)
  useEffect(() => {
    if (!rows) return
    // The window may have opened on a link to one call: the first list leaves that alone.
    const first = met.current === null
    const seen = (met.current ??= new Set())
    const fresh = waiting.filter((r) => !seen.has(r.id))
    for (const r of fresh) seen.add(r.id)
    if (opens && fresh[0]) show((was) => (was.pane && (first || waiting.some((r) => r.id === was.chosen)) ? was : { chosen: fresh[0]!.id, pane: true }))
  }, [rows, waiting, opens])

  const changed = useCallback(() => {
    refresh?.()
    onChanged()
  }, [refresh, onChanged])
  useEffect(() => window.copytrading.engine.onFill(changed), [changed])

  const value = useMemo<Calls>(
    () => ({ posts, config, rows, waiting, accounts, gurus, nameOf, now, status, tab, setTab, only, setOnly, selected, open, pane, close, changed }),
    [posts, config, rows, waiting, accounts, gurus, nameOf, now, status, tab, only, selected, open, pane, close, changed],
  )
  return <CallsContext.Provider value={value}>{children}</CallsContext.Provider>
}
