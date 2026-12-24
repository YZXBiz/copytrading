import { type ReactNode, createContext, useContext } from "react"
import { Glyph } from "@/components/desk/Glyph"
import { GuruFace } from "@/components/desk/Faces"
import type { Route } from "@/features/shell/route"
import { SymbolMark } from "@/features/stock/TickerLink"
import { dateTime, money, timeOfDay } from "@/lib/format"
import { type CallRow, amountOf } from "@/features/activity/call-rows"
import { useCalls } from "@/features/activity/calls-store"
import { goBack } from "./route"
import styles from "./phone.module.css"

/** One choice out of a few, as text with the chosen one filled. */
export function Choices({ label, value, options, onChange, className, disabled }: { label: string; value: string; options: readonly { value: string; label: ReactNode }[]; onChange: (value: string) => void; className?: string; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className={className ?? styles.ranges}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} disabled={disabled} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** The Mac does not answer, so every figure on the phone is from before. */
export const Away = createContext(false)

/** The top of a page opened over a tab: back, what it is, and at most one thing to do. */
export function Head({ tab, title, action }: { tab: Route; title: ReactNode; action?: ReactNode }) {
  const away = useContext(Away)
  return (
    <header className={styles.head}>
      <button type="button" className={styles.round} aria-label="Back" onClick={() => goBack(tab)}>
        <Glyph name="left" size={20} />
      </button>
      <h1>
        {title}
        {away && <small role="status">Mac not reachable</small>}
      </h1>
      <span className={styles.action}>{action}</span>
    </header>
  )
}

/** Who said it and when. */
export function Said({ guru, at, today = true, children }: { guru: string; at: string; today?: boolean; children?: ReactNode }) {
  return (
    <div className={styles.said}>
      <GuruFace name={guru} size={28} />
      <b>{guru}</b>
      <time dateTime={at}>{today ? timeOfDay(at) : dateTime(at)}</time>
      {children}
    </div>
  )
}

/** One call as a row: the stock, what came of it, the guru's words, and what it came to. */
export function CallItem({ row, account = null }: { row: CallRow; account?: string | null }) {
  const amount = amountOf(row, account)
  const { nameOf } = useCalls()
  // Talk is only words, so the words are the line, beside whoever said them.
  const talk = row.state === "talk" && !row.symbol
  return (
    <a className={styles.row} href={`#/activity/${row.id}`} data-call={row.id} data-quiet={row.state === "talk" || row.state === "missed" || row.state === "skipped" || undefined}>
      {row.symbol ? <SymbolMark symbol={row.symbol} size={40} /> : talk ? <GuruFace name={nameOf(row.guruId)} size={40} /> : <span className={styles.noStock}><Glyph name="talk" size={20} /></span>}
      <span className={styles.main}>
        <b className={talk ? "sr-only" : undefined}>{row.title}</b>
        {/* The post is untrusted Discord text: rendered as text, never as HTML. */}
        <small data-words={talk || undefined}>{row.said || "A picture"}</small>
      </span>
      <span className={styles.side}>
        {amount !== null && <b>{money(amount)}</b>}
        {row.state === "waiting" && <i className={styles.waits} aria-label="Waiting for you" />}
        <small>{timeOfDay(row.post.source_at)}</small>
      </span>
    </a>
  )
}
