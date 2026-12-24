import { useEffect, useRef, useState } from "react"
import type { AccountOverview, Bar } from "../../../shared/contract"
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu"
import desk from "@/components/desk/desk.module.css"
import { Nothing } from "@/components/desk/Nothing"
import { count } from "@/features/activity/replies"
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
  return (
    <li className={styles.row}>
      <SymbolMark symbol={position.symbol} size={24} />
      <TickerLink symbol={position.symbol} accountId={accountId} className={styles.link} />
      <span className={styles.quiet}>{stopLine(position)}</span>
      <PositionSparkline bars={bars} />
      <span className={`${styles.shares} ${styles.dim}`} title={sharesText(parseDec(position.owned_qty) ?? 0n, position.symbol)}>
        {count(Number(position.owned_qty))}
      </span>
      <span className={`${styles.price} ${styles.dim}`} title={livePrice === null ? undefined : `Live, read every ${TICK_MS / 1000} seconds`}>
        <Price price={row.price} />
      </span>
      <span>{row.value === null ? "" : money(row.value)}</span>
      <span className={styles.moved} data-direction={!row.gain || Math.abs(row.gain) < 0.005 ? undefined : row.gain < 0 ? "down" : "up"}>
        {row.gain === null ? "" : `${signedMoney(row.gain)} (${percent(Math.abs(row.gainFraction ?? 0), 2)})`}
      </span>
      {lots.length > 0 && (
        <div className={styles.sell}>
          <DropdownMenu label="Sell" items={lots.map((lot) => ({ label: `Sell ${lotLabel(position, lot)}`, onSelect: () => onSell(position, lot) }))} />
        </div>
      )}
    </li>
  )
}

/** The columns a press sorts by; the shares and the price only read. */
const COLUMNS: { label: string; sort?: HoldingsSort; className?: string }[] = [{ label: "Holdings", sort: "name" }, { label: "Shares", className: styles.shares }, { label: "Price", className: styles.price }, { label: "Worth", sort: "value" }, { label: "Gain", sort: "gain" }]

/** What the account holds: each stock with its day line, live price, value and gain. Pressing a stock opens its page; pointing at one offers a sale of one lot. */
export function Holdings({ account, onSell }: { account: AccountOverview; onSell: (position: Position, lot: Lot) => void }) {
  const [sort, setSort] = useState<HoldingsSort>("value")
  const held = sortHoldings(heldPositions(account), sort)
  const prices = useLivePrices(account.account_id, held.map((p) => p.symbol))
  const bars = useBars(account.account_id, held.map((p) => p.symbol))
  return (
    <section className={styles.holdings} aria-label="Holdings">
      {held.length > 0 && (
        <div className={`${desk.band} ${styles.columns}`}>
          {COLUMNS.map(({ label, sort: by, className }) =>
            by ? (
              <button key={label} type="button" aria-pressed={sort === by} title={`Sort by ${label.toLowerCase()}`} onClick={() => setSort(by)}>
                {label}
                {sort === by && by !== "name" ? " ↓" : ""}
              </button>
            ) : (
              <span key={label} className={className}>{label}</span>
            ),
          )}
        </div>
      )}
      {held.length === 0 ? (
        <Nothing title="No stocks bought yet" description="Shares CopyTrading buys show up here." />
      ) : (
        <ul className={styles.list}>
          {held.map((position) => (
            <Row key={position.symbol} accountId={account.account_id} position={position} livePrice={prices[position.symbol] ?? null} bars={bars[position.symbol]} onSell={onSell} />
          ))}
        </ul>
      )}
    </section>
  )
}
