import { useMemo, useState } from "react"
import type { GuruPerformance } from "../../shared/contract"
import { GuruFace } from "@/components/desk/Faces"
import { Nothing } from "@/components/desk/Nothing"
import { heldPositions } from "@/features/account/model"
import { RegionNote } from "@/features/account/RegionNote"
import { CALL_TABS, type CallTab, groupCalls } from "@/features/activity/call-rows"
import { useCalls } from "@/features/activity/calls-store"
import { OlderCalls } from "@/features/activity/OlderCalls"
import type { Guru } from "@/features/gurus/model"
import { useGuruPerformances } from "@/features/gurus/use-gurus"
import { type Route, href } from "@/features/shell/route"
import type { Desk } from "@/features/shell/use-desk"
import { stockHref } from "@/features/stock/stock-link"
import { SymbolMark } from "@/features/stock/TickerLink"
import { money, signedMoney } from "@/lib/format"
import { getTimeZone } from "@/lib/time-zone"
import { useResult } from "@/lib/use-result"
import { toneOf } from "./Line"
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

/** The gurus you copy, and what sales on their calls made. */
export function Gurus() {
  const { gurus } = useCalls()
  const performances = useGuruPerformances(gurus)
  return (
    <div className={styles.scroll}>
      <h1 className={styles.large}>Gurus</h1>
      {performances.status === "error" && <div className={styles.notes}><RegionNote title="What their calls made did not load" message={performances.error} onRetry={performances.retry} /></div>}
      {gurus.length === 0 && <Nothing title="No gurus yet" description="Add one on your Mac, in Connections." />}
      {gurus.map((guru) => {
        const read = performances.status === "ready" ? performances.data[guru.id] : undefined
        const made = read?.ok ? read.value : null
        return (
          <a key={guru.id} className={styles.row} href={href("gurus", guru.id)}>
            <GuruFace name={guru.name} size={40} />
            <span className={styles.main}><b>{guru.name}</b><small>{guru.accounts.length > 0 ? `Into ${guru.accounts.map((a) => a.id).join(", ")}` : "Not copied"}</small></span>
            <span className={styles.side}>
              {made && made.closed_trades > 0 && <b data-tone={toneOf(Number(made.realized_usd))}>{signedMoney(made.realized_usd)}</b>}
              <small>{made ? (made.closed_trades > 0 ? `${made.winning_trades} of ${made.closed_trades} won` : "No sales yet") : read && !read.ok ? "Not loaded" : ""}</small>
            </span>
          </a>
        )
      })}
    </div>
  )
}

/** One guru: what sales on their calls made in the account they are copied into, then their calls. */
export function GuruPage({ guru, tab }: { guru: Guru; tab: Route }) {
  const { rows } = useCalls()
  const account = guru.accounts[0]
  const performance = useResult<GuruPerformance | null>(async () => (account ? window.copytrading.read.getGuruPerformance({ account_id: account.id, guru_id: guru.id }) : { ok: true as const, value: null }), `performance:${guru.id}:${account?.id}`, 60_000)
  const made = performance.status === "ready" ? performance.data : null
  return (
    <>
      <Head tab={tab} title={guru.name} />
      <div className={styles.scroll}>
        <div className={styles.hero}>
          {made && made.closed_trades > 0 && <Money value={Number(made.realized_usd)} />}
          <p>{performance.status === "error" ? performance.error : !account ? "Not copied into an account" : made && (made.closed_trades > 0 ? `from ${made.closed_trades} sales in ${account.id}, ${made.winning_trades} won` : `No sales yet in ${account.id}`)}</p>
        </div>
        <h2 className={styles.title}>Calls</h2>
        {rows?.filter((r) => r.guruId === guru.id).map((row) => <CallItem key={row.id} row={row} />)}
        <OlderCalls />
      </div>
    </>
  )
}

/** Finds a stock you hold or a call, by ticker, by what came of it, or by the guru's words. */
export function Search({ desk }: { desk: Desk }) {
  const { rows } = useCalls()
  const [text, setText] = useState("")
  const asked = text.trim().toLowerCase()
  const held = desk.live.flatMap((a) => heldPositions(a).map((p) => ({ account: a.account_id, symbol: p.symbol, worth: Number(p.market_value ?? 0) }))).filter((h) => h.symbol.toLowerCase().includes(asked))
  const calls = asked ? (rows ?? []).filter((r) => `${r.symbol ?? ""} ${r.title} ${r.said}`.toLowerCase().includes(asked)).slice(0, 40) : []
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
