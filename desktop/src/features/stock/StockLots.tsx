import type { AccountOverview } from "../../../shared/contract"
import desk from "@/components/desk/desk.module.css"
import styles from "@/features/account/account.module.css"
import { parseDec } from "@/features/account/decimal"
import { count } from "@/features/activity/replies"
import { dateTime, signedMoney, signedPercent } from "@/lib/format"
import { sharesText, usd } from "@/lib/quantity"

type Position = AccountOverview["positions"][number]
type Lot = Position["lots"][number]

/** What a buy is up or down: the broker's own figure when it gave one, else the price now against what it cost. */
function gainOf(lot: Lot, price: number | null): { amount: number; share: number | null } | null {
  const paid = parseDec(lot.average_price) === null ? null : Number(lot.average_price)
  const held = Number(lot.remaining_qty)
  const own = lot.unrealized_pl == null ? NaN : Number(lot.unrealized_pl)
  const amount = Number.isFinite(own) ? own : price !== null && paid !== null ? (price - paid) * held : null
  return amount === null ? null : { amount, share: paid !== null && paid * held > 0 ? amount / (paid * held) : null }
}

/** The shares of this stock CopyTrading bought, one line to a buy: when and whose call, how many are left, what each cost, what it is up or down, and a sale of that buy. Nothing when none are held. */
export function StockLots({ symbol, position, price, onSell }: { symbol: string; position: Position | undefined; price: number | null; onSell: (lot: Lot) => void }) {
  const lots = (position?.lots ?? []).filter((lot) => (parseDec(lot.remaining_qty) ?? 0n) > 0n)
  if (lots.length === 0) return null
  return (
    <section className={styles.lots} aria-label={`Your buys of ${symbol}`}>
      <div className={`${desk.band} ${styles.columns}`}>
        <span>Your buys</span>
        <span>Shares</span>
        <span className={styles.cost}>Bought at</span>
        <span>Gain</span>
        <span />
      </div>
      <ul className={styles.list}>
        {lots.map((lot) => {
          const at = lot.bought_at ?? lot.posted_at
          const gain = gainOf(lot, price)
          return (
            <li key={lot.lot_id} className={styles.row}>
              <span className={styles.quiet}>
                <b className={styles.link}>{at ? dateTime(at) : "Date unknown"}</b>
                {lot.guru_id ? `, from ${lot.guru_id}` : ""}
              </span>
              <span className={styles.dim} title={sharesText(parseDec(lot.remaining_qty) ?? 0n, symbol)}>
                {count(Number(lot.remaining_qty))}
              </span>
              <span className={`${styles.cost} ${styles.dim}`}>{lot.average_price ? usd(lot.average_price) : "No price"}</span>
              <span className={styles.moved} data-direction={!gain || Math.abs(gain.amount) < 0.005 ? undefined : gain.amount < 0 ? "down" : "up"}>
                {gain ? `${signedMoney(gain.amount)}${gain.share === null ? "" : ` (${signedPercent(Math.abs(gain.share)).replace("+", "")})`}` : "No price"}
              </span>
              <button type="button" className={desk.raised} aria-label={`Sell this buy of ${symbol}`} onClick={() => onSell(lot)}>
                Sell
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
