import type { GuruPerformance } from "../../../shared/contract"
import { Badge } from "@/components/arc/badge/badge"
import { TickerLink } from "@/features/stock/TickerLink"
import { monthDay, signedMoney } from "@/lib/format"
import styles from "./gurus.module.css"

interface Row {
  name: string
  /** The ticker, beside the name. */
  code?: string
  /** The date, under the name. */
  note?: string
  title?: string
  amount: number
}

const tone = (n: number) => (n === 0 ? undefined : n > 0 ? "gain" : "loss")
const unmatchedNote = (n: number) => `${n === 1 ? "1 sale" : `${n} sales`} could not be matched to the buys it closed, so ${n === 1 ? "it is" : "they are"} left out.`

/** Under the chart of what sales made: the guru's best and worst call, and the sales that could not be matched to a buy. Nothing when there are none. */
export function GuruBreakdown({ performance, accountId }: { performance: GuruPerformance; accountId: string }) {
  const rows: Row[] = [
    ...(performance.best ? [{ name: "Best call", code: performance.best.symbol, note: monthDay(`${performance.best.closed_on}T12:00:00Z`), title: performance.best.excerpt ?? undefined, amount: Number(performance.best.profit_usd) }] : []),
    ...(performance.worst ? [{ name: "Worst call", code: performance.worst.symbol, note: monthDay(`${performance.worst.closed_on}T12:00:00Z`), title: performance.worst.excerpt ?? undefined, amount: Number(performance.worst.profit_usd) }] : []),
  ]
  if (rows.length === 0 && performance.unmatched_sells === 0) return null
  return (
    <ul className={styles.rows} aria-label="Best and worst call">
      {rows.map((row) => (
        <li key={row.name} title={row.title}>
          <span className={styles.rowName}>
            <span>
              {row.name}
              {row.code && (
                <Badge tone="neutral">
                  <TickerLink symbol={row.code} accountId={accountId} />
                </Badge>
              )}
            </span>
            {row.note && <small>{row.note}</small>}
          </span>
          <span className={styles.amount} data-tone={tone(row.amount)}>
            {signedMoney(row.amount)}
          </span>
        </li>
      ))}
      {performance.unmatched_sells > 0 && (
        <li>
          <span className={styles.rowName}>
            <span>Unmatched sells</span>
            <small>{unmatchedNote(performance.unmatched_sells)}</small>
          </span>
          <span className={styles.amount}>{performance.unmatched_sells}</span>
        </li>
      )}
    </ul>
  )
}
