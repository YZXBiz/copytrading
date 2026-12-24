import type { GuruPerformance } from "../../../shared/contract"
import page from "@/features/account/account.module.css"
import { monthDay, signedMoney } from "@/lib/format"
import styles from "./gurus.module.css"

type Series = GuruPerformance["series"]
const direction = (n: number) => (Math.abs(n) < 0.005 ? undefined : n < 0 ? "down" : "up")

/** Up to this many days of sales, each is a bar of its own: a line between two or three points says nothing. */
export const fewDays = (series: Series) => series.length > 0 && series.length <= 5

/** An amount short enough to stand over its bar: cents only under $100. The label for a screen reader has all of it. */
const short = (made: number) => (Math.abs(made) < 100 ? signedMoney(made) : signedMoney(Math.round(made)).replace(".00", ""))

/** What each day's sales made, a bar a day. */
export function DayBars({ series }: { series: Series }) {
  const days = series.map((p, i) => ({ day: monthDay(`${p.day}T12:00:00Z`), made: Number(p.cumulative_usd) - Number(series[i - 1]?.cumulative_usd ?? 0) }))
  const most = Math.max(...days.map((d) => Math.abs(d.made)), 0.01)
  return (
    <span className={styles.bars} role="img" aria-label={`What each day's sales made: ${days.map((d) => `${d.day} ${signedMoney(d.made)}`).join(", ")}`}>
      {days.map((d) => (
        <span key={d.day}>
          <b className={page.moved} data-direction={direction(d.made)}>{short(d.made)}</b>
          <i data-direction={direction(d.made)} style={{ height: `${Math.max(4, (Math.abs(d.made) / most) * 48)}px` }} />
          <small>{d.day}</small>
        </span>
      ))}
    </span>
  )
}
