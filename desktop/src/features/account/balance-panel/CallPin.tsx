import { useCalls } from "@/features/activity/calls-store"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { SymbolMark } from "@/features/stock/TickerLink"
import { stockHref } from "@/features/stock/stock-link"
import { dateTime, money } from "@/lib/format"
import { sourceKey } from "../skipped-calls"
import styles from "../account.module.css"
import type { ChartPin, ChartTrade } from "./pins"

const LISTED = 4

const what = (t: ChartTrade) => `${t.sold ? "Sold" : "Bought"} ${t.symbol}${t.amount === null ? "" : ` ${money(t.amount)}`}`
const when = (t: ChartTrade) => `${dateTime(new Date(t.at).toISOString())}, ${t.guru ? `from ${t.guru}` : "by you"}`

/** One or more trades on the balance line, as the newest one's logo. Hovering says what they were; pressing opens the newest one's call, or the stock when the call is not on hand. */
export function CallPin({ pin, top, accountId }: { pin: ChartPin; top: number; accountId: string }) {
  const { rows, select, setPane } = useCalls()
  const { setOpen: setAssistant } = useAssistantPanel()
  const newest = pin.trades[0]!
  const call = newest.source === null ? undefined : rows?.find((row) => sourceKey(row.post) === newest.source)
  const more = pin.trades.length - LISTED
  return (
    <a
      href={stockHref(newest.symbol, accountId)}
      className={styles.pin}
      style={{ left: `${pin.x * 100}%`, top: `${top}%` }}
      onClick={(event) => {
        if (!call) return
        event.preventDefault()
        select(call.id)
        setPane(true)
        setAssistant(false)
      }}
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
