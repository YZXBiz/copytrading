import { type RefObject, memo, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useReducedMotion } from "motion/react"
import { AccountTile } from "@/components/desk/Faces"
import { CallMark } from "@/components/desk/CallMark"
import desk from "@/components/desk/desk.module.css"
import { Glyph } from "@/components/desk/Glyph"
import { SymbolMark } from "@/features/stock/TickerLink"
import type { AccountOverview } from "../../../shared/contract"
import { dateTime, money, timeOfDay } from "@/lib/format"
import { getTimeZone } from "@/lib/time-zone"
import { type CallRow, amountOf, groupCalls } from "./call-rows"
import { daySummary } from "./post-bucket"
import { useCalls } from "./calls-store"
import styles from "./calls.module.css"

/** More lines than this moving at once is a new list, not a line changing place. */
const MOST_MOVED = 60

/** A line that changes place glides there: each line that was on screen starts from where it was. A new `list` (another tab or account) starts fresh. */
function useGlide(box: RefObject<HTMLElement | null>, order: string, list: string) {
  const reduced = useReducedMotion()
  const last = useRef<{ list: string; tops: Map<string, number> }>({ list, tops: new Map() })
  useLayoutEffect(() => {
    const lines = [...(box.current?.querySelectorAll<HTMLElement>("[data-call]") ?? [])]
    const tops = new Map(lines.map((line) => [line.dataset.call!, line.offsetTop]))
    const before = last.current
    last.current = { list, tops }
    if (reduced || before.list !== list) return
    const moved = lines.filter((line) => before.tops.has(line.dataset.call!) && before.tops.get(line.dataset.call!) !== line.offsetTop)
    if (moved.length > MOST_MOVED) return
    for (const line of moved) line.animate([{ transform: `translateY(${before.tops.get(line.dataset.call!)! - line.offsetTop}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.3,.7,.2,1)" })
  }, [box, order, list, reduced])
}

const Line = memo(function Line({ row, account, accounts, on, onOpen }: { row: CallRow; account: string | null; accounts: AccountOverview[]; on: boolean; onOpen: (id: number) => void }) {
  const amount = amountOf(row, account)
  const done = row.state === "copied" || row.state === "waiting"
  return (
    <button type="button" className={styles.line} data-call={row.id} data-quiet={!done || undefined} aria-current={on || undefined} onClick={() => onOpen(row.id)}>
      <CallMark state={row.state} />
      {row.symbol ? (
        <SymbolMark symbol={row.symbol} size={24} />
      ) : (
        <span className={styles.noStock}>
          <Glyph name="talk" />
        </span>
      )}
      <strong>{row.title}</strong>
      {/* The post is untrusted Discord text: rendered as text, never as HTML. */}
      <span className={styles.said}>{row.said || "A picture"}</span>
      <span className={styles.tiles}>
        {account === null &&
          accounts.length > 1 &&
          row.accounts.map((id) => (
            <span key={id} title={id}>
              <AccountTile id={id} accounts={accounts} size={18} />
            </span>
          ))}
      </span>
      <span className={styles.amount}>{amount === null ? "" : money(amount)}</span>
      <time dateTime={row.post.source_at} title={dateTime(row.post.source_at)}>
        {timeOfDay(row.post.source_at)}
      </time>
    </button>
  )
})

/** Calls as lines, the ones that wait first and the rest by day, each group under a band that folds it. A line opens its call in the pane. `list` names what is listed, so a change of tab does not send every line gliding. */
export function CallLines({ rows, account, list }: { rows: CallRow[]; account: string | null; list: string }) {
  const { accounts, now, selected, select, pane, setPane } = useCalls()
  const [shut, setShut] = useState<ReadonlySet<string>>(new Set())
  const box = useRef<HTMLDivElement>(null)
  const zone = getTimeZone()
  const groups = useMemo(() => groupCalls(rows, now, zone), [rows, now, zone])
  useGlide(box, groups.map((g) => `${g.key}:${shut.has(g.key)}:${g.rows.map((r) => r.id).join()}`).join("|"), list)
  // Stable, so a press redraws the two lines it changes and not the whole list.
  const open = useMemo(
    () => (id: number) => {
      select(id)
      setPane(true)
    },
    [select, setPane],
  )
  const kinds = useMemo(() => accounts.map((a) => a.environment), [accounts])

  return (
    <div ref={box}>
      {groups.map((group) => {
        const folded = shut.has(group.key)
        const spent = group.key === "waiting" ? null : daySummary(group.rows.map((r) => r.post), kinds, account)
        return (
          <section key={group.key} className={desk.group} aria-label={group.label}>
            <button
              type="button"
              className={desk.band}
              aria-expanded={!folded}
              onClick={() =>
                setShut((was) => {
                  const next = new Set(was)
                  if (!next.delete(group.key)) next.add(group.key)
                  return next
                })
              }
            >
              <Glyph name="down" size={12} />
              {group.label}
              <small>{group.rows.length}</small>
              {spent && <span className={desk.bandNote}>{spent}</span>}
            </button>
            {!folded && group.rows.map((row) => <Line key={row.id} row={row} account={account} accounts={accounts} on={pane && selected?.id === row.id} onOpen={open} />)}
          </section>
        )
      })}
    </div>
  )
}
