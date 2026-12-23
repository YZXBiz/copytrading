import { SymbolMark } from "@/features/stock/TickerLink"
import { stockHref } from "@/features/stock/stock-link"
import { dateTime } from "@/lib/format"
import styles from "../account.module.css"
import { formatUsd } from "./format"
import type { ChartPin, ChartTrade } from "./pins"

const LISTED = 4

const what = (t: ChartTrade) => `${t.sold ? "Sold" : "Bought"} ${t.symbol}${t.amount === null ? "" : ` ${formatUsd(t.amount)}`}`
const when = (t: ChartTrade) => `${dateTime(new Date(t.at).toISOString())}, ${t.guru ? `from ${t.guru}` : "by you"}`

/** One or more trades on the balance line, as the newest one's logo. Hovering says what they were; pressing opens the stock. */
export function CallPin({ pin, top, accountId }: { pin: ChartPin; top: number; accountId: string }) {
  const newest = pin.trades[0]!
  const more = pin.trades.length - LISTED
  return (
    <a
      href={stockHref(newest.symbol, accountId)}
      className={styles.pin}
      style={{ left: `${pin.x * 100}%`, top: `${top}%` }}
      data-sold={newest.sold || undefined}
      data-edge={pin.x < 0.2 ? "start" : pin.x > 0.8 ? "end" : undefined}
      aria-label={pin.trades.map((t) => `${what(t)}, ${when(t)}`).join(". ")}
    >
      <SymbolMark symbol={newest.symbol} size={24} />
      {pin.trades.length > 1 && <span className={styles.pinCount}>{pin.trades.length}</span>}
      <span className={styles.pinTip} aria-hidden="true">
        {pin.trades.slice(0, LISTED).map((t) => (
          <span key={t.sequence}>
            <strong>{what(t)}</strong>
            <small>{when(t)}</small>
          </span>
        ))}
        {more > 0 && <small>{`and ${more} more`}</small>}
      </span>
    </a>
  )
}
