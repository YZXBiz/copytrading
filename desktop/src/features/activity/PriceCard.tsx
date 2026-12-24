import { money, signedPercent } from "@/lib/format"
import type { CallRow } from "./call-rows"
import { useCallPrice } from "./use-call-price"
import styles from "./calls.module.css"

const TOP = 24
const TALL = 64

/** Where the call was made and where the stock is now: its price, today's, how far apart they are, and the line between them. */
export function PriceCard({ row, symbol }: { row: CallRow; symbol: string }) {
  const { named, price, moved, line, at } = useCallPrice(row, symbol)
  if (price === null && !named) return null
  const values = [...line.map((p) => p.value), ...(named && line.length > 0 ? [named.price] : [])]
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const x = (i: number) => (i / Math.max(1, line.length - 1)) * 100
  const y = (value: number) => TOP + TALL * (1 - (value - low) / Math.max(1e-9, high - low))

  return (
    <div className={styles.price}>
      <header>
        <span>
          {named && (
            <>
              {named.stop ? "Stop" : "Call"}
              <b>{money(named.price)}</b>
            </>
          )}
        </span>
        <span>
          {price !== null && (
            <>
              Now
              <b>{money(price)}</b>
            </>
          )}
          {moved !== null && <b data-moved={Math.abs(moved) < 0.00005 ? undefined : moved < 0 ? "down" : "up"}>{signedPercent(moved, 2)}</b>}
        </span>
      </header>
      <div className={styles.plot}>
        {line.length > 1 && (
          <>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {named && <path d={`M0 ${y(named.price)}H100`} stroke="var(--call)" strokeOpacity=".5" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />}
              <path d={line.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(p.value).toFixed(2)}`).join("")} fill="none" stroke="var(--ink)" strokeOpacity=".88" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {named && !named.stop && <i className={styles.at} style={{ left: `${Math.min(97, Math.max(3, x(at)))}%`, top: `${y(named.price)}%` }} />}
          </>
        )}
      </div>
    </div>
  )
}
