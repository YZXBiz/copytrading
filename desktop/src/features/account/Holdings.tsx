import { useEffect, useRef, useState } from "react"
import type { AccountOverview, Bar } from "../../../shared/contract"
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import { Button } from "@/components/arc/button/button"
import { TICK_MS, liveRow, tickDirection } from "@/features/live/live"
import { useLivePrices } from "@/features/live/use-live-prices"
import { SymbolMark, TickerLink } from "@/features/stock/TickerLink"
import { money, monthDay, percent, signedMoney } from "@/lib/format"
import { sharesText } from "@/lib/quantity"
import styles from "./account.module.css"
import { parseDec } from "./decimal"
import { type HoldingsSort, sortHoldings } from "./holdings-sort"
import { heldPositions } from "./model"
import { PositionSparkline } from "./PositionSparkline"
import { stopLine } from "./stops"
import { useBars } from "./use-bars"

type Position = AccountOverview["positions"][number]
type Lot = Position["lots"][number]

/** Lots with shares left to sell. */
export const sellable = (position: Position) => position.lots.filter((lot) => (parseDec(lot.remaining_qty) ?? 0n) > 0n)

/** "赵哥, Oct 22, 2.052 shares": which buy a lot is. */
export const lotLabel = (position: Position, lot: Lot) =>
  [lot.guru_id ?? "A post", lot.posted_at && monthDay(lot.posted_at), sharesText(parseDec(lot.remaining_qty) ?? 0n, position.symbol)].filter(Boolean).join(", ")

/** "6.68 shares": enough of it to know the position; the stock's page has every digit. */
const sharesHeld = (quantity: string) => {
  const held = Number(quantity)
  return `${held.toLocaleString("en-US", { maximumFractionDigits: held < 1 ? 4 : 2 })} ${held === 1 ? "share" : "shares"}`
}

/** A live figure that flashes in the direction it moved. */
function Price({ price }: { price: number | null }) {
  const last = useRef(price)
  const moved = tickDirection(last.current, price)
  useEffect(() => {
    last.current = price
  }, [price])
  if (price === null) return <span className={styles.muted}>No price</span>
  return (
    <span key={price} className={styles.tick} data-moved={moved ?? undefined}>
      {money(price)}
    </span>
  )
}

function Row({ accountId, position, livePrice, bars, onSell }: { accountId: string; position: Position; livePrice: number | null; bars: Bar[] | undefined; onSell: (position: Position, lot: Lot) => void }) {
  const row = liveRow(position, livePrice)
  const lots = sellable(position)
  const stop = stopLine(position)
  return (
    <li className={styles.holding}>
      <SymbolMark symbol={position.symbol} />
      <div className={styles.holdingName}>
        <span>
          <TickerLink symbol={position.symbol} accountId={accountId} className={styles.holdingLink} />
          <span className={styles.holdingShares}>{sharesHeld(position.owned_qty)}</span>
        </span>
        {stop && <span className={styles.holdingStop}>{stop}</span>}
      </div>
      <PositionSparkline bars={bars} />
      <span title={livePrice === null ? undefined : `Live, read every ${TICK_MS / 1000} seconds`}>
        <Price price={row.price} />
      </span>
      <span>{row.value === null ? "" : money(row.value)}</span>
      <span className={styles.holdingGain} data-direction={(row.gain ?? 0) < 0 ? "down" : "up"}>
        {row.gain === null ? "" : `${signedMoney(row.gain)} (${percent(Math.abs(row.gainFraction ?? 0), 2)})`}
      </span>
      {lots.length > 0 && (
        <div className={styles.holdingSell}>
          <DropdownMenu label="Sell" items={lots.map((lot) => ({ label: `Sell ${lotLabel(position, lot)}`, onSelect: () => onSell(position, lot) }))} />
        </div>
      )}
    </li>
  )
}

/** The columns a press sorts by; the price only reads. */
const COLUMNS: { label: string; sort?: HoldingsSort }[] = [{ label: "Holdings", sort: "name" }, { label: "Price" }, { label: "Value", sort: "value" }, { label: "Gain", sort: "gain" }]

/** What the account holds: each stock with its day line, live price, value and gain. Pressing a stock opens its page; pointing at one offers a sale of one lot. */
export function Holdings({ account, onRefresh, onSell }: { account: AccountOverview; onRefresh: () => void; onSell: (position: Position, lot: Lot) => void }) {
  const [sort, setSort] = useState<HoldingsSort>("value")
  const held = sortHoldings(heldPositions(account), sort)
  const prices = useLivePrices(account.account_id, held.map((p) => p.symbol))
  const bars = useBars(account.account_id, held.map((p) => p.symbol))
  return (
    <section className={styles.table} aria-label="Holdings">
      {held.length > 0 && (
        <div className={styles.columns}>
          {COLUMNS.map(({ label, sort: by }) =>
            by ? (
              <button key={label} type="button" aria-pressed={sort === by} title={`Sort by ${label.toLowerCase()}`} onClick={() => setSort(by)}>
                {label}
              </button>
            ) : (
              <span key={label}>{label}</span>
            ),
          )}
        </div>
      )}
      {held.length === 0 ? (
        <EmptyState
          title="No stocks bought yet"
          description="Shares CopyTrading buys show up here."
          action={
            <Button type="button" variant="secondary" size="sm" onClick={onRefresh}>
              Refresh
            </Button>
          }
        />
      ) : (
        <ul className={styles.holdings}>
          {held.map((position) => (
            <Row key={position.symbol} accountId={account.account_id} position={position} livePrice={prices[position.symbol] ?? null} bars={bars[position.symbol]} onSell={onSell} />
          ))}
        </ul>
      )}
    </section>
  )
}
