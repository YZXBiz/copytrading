import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import type { AccountOverview, SourceActivity, TradingConfiguration, TradingStatus } from "../../../shared/contract"
import { sourceKey } from "@/features/account/skipped-calls"
import { useSkippedCalls } from "@/features/account/skipped-calls"
import { type Guru, guruDirectory, guruName } from "@/features/gurus/model"
import { type Route, href } from "@/features/shell/route"
import { readClock } from "@/lib/clock"
import { type CallRow, type CallTab, callRow, followedPosts } from "./call-rows"
import { type Posts, usePosts } from "./use-posts"

// The gurus' posts, read once for the whole window: the list, the pane beside every page, the stock and guru pages and the search
// all show the same ones, so they never disagree and the engine is asked once.

/** A guard on reading back to one older post. */
const MAX_POSTS = 2000

export interface CallsFilter {
  account: string | null
  guru: string | null
}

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
  filter: CallsFilter
  setFilter: (filter: CallsFilter) => void
  /** The call in the pane: the one chosen, else the first that waits, else the newest that was a call. */
  selected: CallRow | null
  /** Shows a call in the pane; null goes back to the one that needs the owner most. */
  select: (id: number | null) => void
  pane: boolean
  setPane: (open: boolean) => void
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

/** At most this wide is a phone: the same width the styles use. */
const PHONE = 700

export function CallsProvider({ route, accounts, config, ready, status, onChanged, children }: { route: Route; accounts: AccountOverview[]; config: TradingConfiguration | null; ready: boolean; status: TradingStatus | null; onChanged: () => void; children: ReactNode }) {
  const posts = usePosts((before_seq, limit) => window.copytrading.read.getSourceActivity({ before_seq, limit }), `activity:${ready}`)
  const skipped = useSkippedCalls()
  const now = useMinute()
  const [tab, setTab] = useState<CallTab>("all")
  const [filter, setFilter] = useState<CallsFilter>({ account: null, guru: null })
  const [chosen, select] = useState<number | null>(null)
  // Beside the page on the Mac; on a phone the call covers it, so it waits for a tap.
  const [pane, setPane] = useState(() => window.innerWidth > PHONE)

  const items = posts.status === "ready" ? posts.items : null
  const rowOf = useCallback((post: SourceActivity) => callRow(post, now, skipped?.has(sourceKey(post)) ?? false), [now, skipped])
  const rows = useMemo(() => (items && skipped ? followedPosts(items, config).map(rowOf) : null), [items, skipped, config, rowOf])
  const waiting = useMemo(() => (rows ?? []).filter((r) => r.state === "waiting"), [rows])
  const gurus = useMemo(() => guruDirectory(config), [config])
  const nameOf = useCallback((id: string | null) => guruName(gurus, id), [gurus])

  // A link to one post (a notification, the menu bar, the search) opens it in the pane, then leaves the address at the list: J and K
  // move the choice without adding a step to Back, and the same link pressed again opens it again.
  useEffect(() => {
    if (route.screen !== "activity" || !route.id) return
    select(Number(route.id))
    setPane(true)
    setTab("all")
    setFilter({ account: null, guru: null })
    window.history.replaceState(null, "", href("activity"))
  }, [route])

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

  const selected = found ?? waiting[0] ?? rows?.find((r) => r.state !== "talk" && r.state !== "reading") ?? rows?.[0] ?? null
  // A call that waits stays in the pane once shown: a newer one must never take its place under a finger about to press.
  useEffect(() => {
    if (chosen === null && selected?.state === "waiting") select(selected.id)
  }, [chosen, selected])

  const refresh = posts.status === "ready" ? posts.refresh : posts.status === "error" ? posts.retry : undefined
  const changed = useCallback(() => {
    refresh?.()
    onChanged()
  }, [refresh, onChanged])
  useEffect(() => window.copytrading.engine.onFill(changed), [changed])

  const value = useMemo<Calls>(
    () => ({ posts, config, rows, waiting, accounts, gurus, nameOf, now, status, tab, setTab, filter, setFilter, selected, select, pane, setPane, changed }),
    [posts, config, rows, waiting, accounts, gurus, nameOf, now, status, tab, filter, selected, pane, changed],
  )
  return <CallsContext.Provider value={value}>{children}</CallsContext.Provider>
}
