import { useLivePrices } from "@/features/live/use-live-prices"
import { money, signedPercent } from "@/lib/format"
import { useResult } from "@/lib/use-result"
import { type CallRow, callPrice } from "./call-rows"
import { useCalls } from "./calls-store"
import { callIndex, dailyPoints, rangeFor, sessionPoints } from "./price-around"
import styles from "./calls.module.css"

const TOP = 24
const TALL = 64

/** Where the call was made and where the stock is now: its price, today's, how far apart they are, and the line between them. */
export function PriceCard({ row, symbol }: { row: CallRow; symbol: string }) {
  const { accounts, now } = useCalls()
  const { post } = row
  const account = (accounts.find((a) => row.accounts.includes(a.account_id)) ?? accounts[0])?.account_id ?? ""
  const live = useLivePrices(account, account ? [symbol] : [])[symbol]
  const history = useResult(
    async () => {
      if (!account) return { ok: true as const, value: [] }
      const { read } = window.copytrading
      const session = await read.getBars({ account_id: account, symbols: [symbol] })
      const today = session.ok ? sessionPoints(session.value[symbol] ?? [], post) : null
      if (today) return { ok: true as const, value: today }
      const daily = await read.getDailyBars({ account_id: account, symbol, range: rangeFor(post, now) })
      return daily.ok ? { ok: true as const, value: dailyPoints(daily.value, post) } : daily
    },
    `price:${account}:${symbol}:${row.id}`,
    60_000,
  )

  const named = callPrice(post)
  const past = history.status === "ready" ? history.data : []
  const price = live ?? past.at(-1)?.value ?? null
  if (price === null && !named) return null
  const line = price !== null && past.length > 0 ? [...past, { at: now.getTime(), value: price }] : []
  const values = [...line.map((p) => p.value), ...(named && line.length > 0 ? [named.price] : [])]
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const x = (i: number) => (i / Math.max(1, line.length - 1)) * 100
  const y = (value: number) => TOP + TALL * (1 - (value - low) / Math.max(1e-9, high - low))
  const moved = named && !named.stop && price !== null ? price / named.price - 1 : null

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
            {named && !named.stop && <i className={styles.at} style={{ left: `${Math.min(97, Math.max(3, x(callIndex(line, post))))}%`, top: `${y(named.price)}%` }} />}
          </>
        )}
      </div>
    </div>
  )
}
