import { useState } from "react"
import type { AccountOverview, DailyRange, PositionLot } from "../../shared/contract"
import { GuruFace } from "@/components/desk/Faces"
import { sellable } from "@/features/account/Holdings"
import { LotSaleSheet } from "@/features/account/LotSaleSheet"
import { RegionNote } from "@/features/account/RegionNote"
import { stopLine } from "@/features/account/stops"
import { useCalls } from "@/features/activity/calls-store"
import { count } from "@/features/activity/replies"
import type { Route } from "@/features/shell/route"
import type { Desk } from "@/features/shell/use-desk"
import { STOCK_RANGES } from "@/features/stock/candles"
import { accountOfHash } from "@/features/stock/stock-link"
import { useStock } from "@/features/stock/use-stock"
import { dateTime, money, percent, signedMoney } from "@/lib/format"
import { isCoin, usd } from "@/lib/quantity"
import { Line, toneOf } from "./Line"
import { Choices, CallItem, Head } from "./parts"
import { Money } from "./Home"
import styles from "./phone.module.css"

const NAMES: Partial<Record<DailyRange, string>> = { month: "past month", six_months: "past 6 months", year: "past year" }
const RANGES = STOCK_RANGES.map(({ value, spec }) => ({ value, label: spec.label }))

function Page({ symbol, account, tab, desk }: { symbol: string; account: AccountOverview; tab: Route; desk: Desk }) {
  const [range, setRange] = useState<DailyRange>("month")
  const [point, setPoint] = useState<number | null>(null)
  const [lot, setLot] = useState<PositionLot | null>(null)
  const { nameOf } = useCalls()
  const { bars, candles, position, price, guru, held, calls } = useStock(symbol, account, range)
  // The bars before the range only warm the Mac's averages.
  const shown = STOCK_RANGES.find((r) => r.value === range)!.spec.count
  const days = bars.status === "ready" ? bars.data.slice(-shown) : []
  const closes = candles.slice(-shown).map((c) => c.c)
  const values = closes.length > 0 && price !== null ? [...closes.slice(0, -1), price] : closes
  const at = point === null ? price : (values[point] ?? price)
  const first = values[0]
  const moved = at !== null && first ? at - first : null
  const lots = position ? sellable(position) : []
  const bought = lots.flatMap((l) => {
    const when = l.bought_at ?? l.posted_at
    const i = when ? days.findLastIndex((bar) => Date.parse(bar.at) <= Date.parse(when)) : -1
    return i >= 0 ? [i] : []
  })
  return (
    <>
      <Head tab={tab} title={symbol} />
      <div className={styles.scroll}>
        <div className={styles.hero}>
          {at === null ? <p>No price</p> : <Money value={at} />}
          <p>
            {moved !== null && first && <b data-tone={toneOf(moved)}>{`${signedMoney(moved)} (${percent(Math.abs(moved / first), 2)})`}</b>} {point === null ? NAMES[range] : `by ${candles.slice(-shown)[point]?.label}`}
          </p>
        </div>
        {bars.status === "error" ? (
          <div className={styles.notes}><RegionNote title="Prices did not load" message={bars.error} onRetry={bars.retry} /></div>
        ) : (
          <Line values={values} tone={toneOf(price !== null && first ? price - first : null)} dots={[...new Set(bought)]} label={`${symbol}, ${NAMES[range]}`} point={point} onPoint={setPoint} />
        )}
        <Choices label="Price range" value={range} options={RANGES} onChange={(value) => { setPoint(null); setRange(value as DailyRange) }} />

        <h2 className={styles.title}>You have</h2>
        {held && position ? (
          <dl className={styles.facts}>
            <div><dt>Worth</dt><dd>{money(held.value)}</dd></div>
            <div><dt>{isCoin(symbol) ? "Coins" : "Shares"}</dt><dd>{count(Number(position.owned_qty))}</dd></div>
            {held.gain !== null && <div><dt>Gain</dt><dd data-tone={toneOf(held.gain)}>{`${signedMoney(held.gain)} (${percent(Math.abs(held.gainFraction ?? 0), 2)})`}</dd></div>}
            {stopLine(position) && <div><dt>{stopLine(position)}</dt></div>}
            <div><dt>Account</dt><dd>{`${account.account_id}, ${account.environment}`}</dd></div>
          </dl>
        ) : (
          <p className={styles.quiet}>{`${account.account_id} doesn't hold any.`}</p>
        )}

        {lots.length > 0 && <h2 className={styles.title}>Bought</h2>}
        {lots.map((l) => {
          const when = l.bought_at ?? l.posted_at
          return (
            <div key={l.lot_id} className={styles.row}>
              <GuruFace name={l.guru_id ? nameOf(l.guru_id) : "?"} size={40} />
              <span className={styles.main}><b>{l.guru_id ? nameOf(l.guru_id) : "A post"}</b><small>{when ? dateTime(when) : "Date unknown"}</small></span>
              <span className={styles.side}><b>{count(Number(l.remaining_qty))}</b><small>{l.average_price ? `at ${usd(l.average_price)}` : "No price"}</small></span>
              {lots.length > 1 && <button type="button" className={styles.pill} aria-label={`Sell this buy of ${symbol}`} onClick={() => setLot(l)}>Sell</button>}
            </div>
          )
        })}

        {calls && calls.length > 0 && <h2 className={styles.title}>Calls</h2>}
        {calls?.map((row) => <CallItem key={row.id} row={row} account={account.account_id} />)}
      </div>
      {lots.length === 1 && <div className={styles.answer}><button type="button" className={styles.solid} onClick={() => setLot(lots[0]!)}>Sell</button></div>}
      {lot && (
        <LotSaleSheet
          target={{ accountId: account.account_id, environment: account.environment, symbol, lot, guruName: guru, currentPrice: position?.current_price ?? null }}
          onClose={() => {
            setLot(null)
            desk.accounts.retry()
          }}
        />
      )}
    </>
  )
}

/** A stock: its price, what you have of it, each buy, and selling one. */
export function Stock({ symbol, tab, desk }: { symbol: string; tab: Route; desk: Desk }) {
  const named = accountOfHash(window.location.hash)
  const account = desk.all.find((a) => a.account_id === named) ?? desk.all.find((a) => a.positions.some((p) => p.symbol === symbol)) ?? desk.live[0]
  if (!account) return <><Head tab={tab} title={symbol} /><div className={styles.alone} role="status">Loading</div></>
  return <Page key={`${account.account_id}:${symbol}`} symbol={symbol} account={account} tab={tab} desk={desk} />
}
