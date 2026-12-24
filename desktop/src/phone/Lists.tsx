import { useMemo, useState } from "react"
import { Nothing } from "@/components/desk/Nothing"
import { heldPositions } from "@/features/account/model"
import { RegionNote } from "@/features/account/RegionNote"
import { CALL_TABS, type CallTab, groupCalls } from "@/features/activity/call-rows"
import { useCalls } from "@/features/activity/calls-store"
import { OlderCalls } from "@/features/activity/OlderCalls"
import { dayWindow } from "@/features/activity/time"
import { GuruCard } from "@/features/gurus/GuruCard"
import { GuruFacts } from "@/features/gurus/GuruFacts"
import { type Guru, trendRows } from "@/features/gurus/model"
import { manyAccounts, useGuruRows } from "@/features/gurus/use-gurus"
import type { Route } from "@/features/shell/route"
import type { Desk } from "@/features/shell/use-desk"
import { stockHref } from "@/features/stock/stock-link"
import { SymbolMark } from "@/features/stock/TickerLink"
import { readClock } from "@/lib/clock"
import { money, monthDay } from "@/lib/format"
import { getTimeZone } from "@/lib/time-zone"
import { useResult } from "@/lib/use-result"
import { Line, toneOf } from "./Line"
import { Money } from "./Home"
import { CallItem, Choices, Head } from "./parts"
import styles from "./phone.module.css"

/** Every call, the ones that wait first, then by day. */
export function Calls() {
  const { posts, rows, waiting, now } = useCalls()
  const [tab, setTab] = useState<CallTab>("all")
  const states = CALL_TABS.find((t) => t.value === tab)!.states
  const groups = useMemo(() => groupCalls((rows ?? []).filter((r) => !states || states.includes(r.state)), now, getTimeZone()), [rows, states, now])
  return (
    <div className={styles.scroll}>
      <h1 className={styles.large}>Calls</h1>
      <Choices className={styles.filters} label="Show" value={tab} onChange={(value) => setTab(value as CallTab)} options={CALL_TABS.map((t) => ({ value: t.value, label: t.value === "waiting" && waiting.length > 0 ? `${t.label} ${waiting.length}` : t.label }))} />
      {posts.status === "error" && <div className={styles.notes}><RegionNote title="Calls did not load" message={posts.error} onRetry={posts.retry} /></div>}
      {rows !== null && groups.length === 0 && <Nothing title={tab === "waiting" ? "Nothing is waiting for you" : "No calls here"} description={tab === "waiting" ? "A call that needs your answer shows up here on its own." : "Calls show up here as they come in."} />}
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h2 className={styles.title}>{group.label}</h2>
          {group.rows.map((row) => <CallItem key={row.id} row={row} />)}
        </section>
      ))}
      {rows !== null && <OlderCalls />}
    </div>
  )
}

/** The gurus you copy, each with what sales on their calls made. */
export function Gurus({ desk }: { desk: Desk }) {
  const { gurus } = useCalls()
  const { rows, failed } = useGuruRows(gurus, desk.all, new Set(desk.config?.accounts.map((a) => a.id)))
  return (
    <div className={styles.scroll}>
      <h1 className={styles.large}>Gurus</h1>
      {failed && <div className={styles.notes}><RegionNote title={failed.title} message={failed.error} onRetry={failed.retry} /></div>}
      {gurus.length === 0 && <Nothing title="No gurus yet" description="Add one on your Mac, in Connections." />}
      <div className={styles.cards}>{rows.map((row) => <GuruCard key={row.guru.id} row={row} where={manyAccounts(gurus)} />)}</div>
    </div>
  )
}

/** One guru: what sales on their calls made in the account they are copied into and how it got there, then their calls. */
export function GuruPage({ guru, tab, desk }: { guru: Guru; tab: Route; desk: Desk }) {
  const { rows: calls } = useCalls()
  const { rows, failed } = useGuruRows([guru], desk.all, new Set(desk.config?.accounts.map((a) => a.id)))
  const [point, setPoint] = useState<number | null>(null)
  const { performance, held, failed: unread } = rows[0]!
  const window_ = dayWindow(readClock())
  const day = useResult(() => window.copytrading.read.getGuruDayStats(window_), `day:${window_.day_start}`, 30_000)
  const posts = day.status === "ready" ? (day.data.gurus.find((s) => s.guru_id === guru.id)?.posts ?? 0) : null
  const account = guru.accounts[0]
  const days = performance ? trendRows(performance.series, null, readClock()) : []
  const at = point === null ? undefined : days[point]
  const sold = performance !== null && performance.closed_trades > 0
  const figure = at?.value ?? (sold ? Number(performance.realized_usd) : (held?.gain ?? null))
  const theirs = calls?.filter((r) => r.guruId === guru.id)
  return (
    <>
      <Head tab={tab} title={guru.name} />
      <div className={styles.scroll}>
        <div className={styles.hero}>
          {performance && figure !== null && <Money value={figure} made />}
          <p>{unread ?? (!account ? "Not copied into an account" : !performance ? "" : at ? monthDay(`${at.day}T12:00:00Z`) : sold ? "" : held ? "Nothing sold yet" : "Nothing bought yet")}</p>
        </div>
        {failed && <div className={styles.notes}><RegionNote title={failed.title} message={failed.error} onRetry={failed.retry} /></div>}
        {days.length > 1 && <Line values={days.map((d) => d.value)} tone={toneOf(Number(performance!.realized_usd))} label="What sales made, by day" base={0} baseColor="var(--ink-3)" point={point} onPoint={setPoint} />}
        {account && <div className={styles.foot}><GuruFacts stats={{ postsToday: posts, tradedToday: null, waiting: 0 }} performance={performance} holdings={held} accountId={account.id} /></div>}
        <h2 className={styles.title}>Calls</h2>
        {theirs?.map((row) => <CallItem key={row.id} row={row} />)}
        <OlderCalls />
      </div>
    </>
  )
}

/** Finds a stock you hold or a call, by ticker, by what came of it, or by the guru's words. Before anything is typed, the latest calls. */
export function Search({ desk }: { desk: Desk }) {
  const { rows } = useCalls()
  const [text, setText] = useState("")
  const asked = text.trim().toLowerCase()
  const held = desk.live.flatMap((a) => heldPositions(a).map((p) => ({ account: a.account_id, symbol: p.symbol, worth: Number(p.market_value ?? 0) }))).filter((h) => h.symbol.toLowerCase().includes(asked))
  const calls = (rows ?? []).filter((r) => (asked ? `${r.symbol ?? ""} ${r.title} ${r.said}`.toLowerCase().includes(asked) : r.symbol !== null)).slice(0, asked ? 40 : 6)
  return (
    <div className={styles.scroll}>
      <h1 className="sr-only">Search</h1>
      <input className={styles.find} type="search" aria-label="Search" placeholder="A stock or a call" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
      {held.length > 0 && <h2 className={styles.title}>You hold</h2>}
      {held.map((h) => (
        <a key={`${h.account} ${h.symbol}`} className={styles.row} href={stockHref(h.symbol, h.account)}>
          <SymbolMark symbol={h.symbol} size={40} />
          <span className={styles.main}><b>{h.symbol}</b><small>{h.account}</small></span>
          <span className={styles.side}><b>{money(h.worth)}</b></span>
        </a>
      ))}
      {calls.length > 0 && <h2 className={styles.title}>Calls</h2>}
      {calls.map((row) => <CallItem key={row.id} row={row} />)}
      {asked && held.length === 0 && calls.length === 0 && <Nothing title="Nothing found" description="Try a ticker, or a word from the post." />}
    </div>
  )
}
