import type { AccountFeedItem } from "../../../../shared/contract"
import type { BalanceRow } from "./range-view"

// The buys and sells on the balance line: where each one sits, and which ones share a mark.

export interface ChartTrade {
  sequence: number
  at: number
  symbol: string
  sold: boolean
  amount: number | null
  /** Who called it; null when the owner made the trade. */
  guru: string | null
  /** The post it copied, to open it. */
  source: string | null
}

export interface ChartPin {
  /** Where along the plot, 0 to 1. */
  x: number
  /** The balance on the line there. */
  balance: number
  /** What it stands for, newest first. */
  trades: ChartTrade[]
}

/** The orders that bought or sold something; one that was cancelled, or a changed limit, has no place on the line. */
export const tradesOf = (items: AccountFeedItem[]): ChartTrade[] =>
  items.flatMap((item) =>
    item.symbol && (item.kind === "bought" || item.kind === "sold")
      ? [{ sequence: item.sequence, at: Date.parse(item.at), symbol: item.symbol, sold: item.kind === "sold", amount: item.amount === null ? null : Number(item.amount), guru: item.guru_id, source: item.message_id }]
      : [],
  )

/** The trades inside the range, each on the line where it happened. Trades closer together than `gap` of the plot share one pin. */
export function chartPins(trades: ChartTrade[], rows: BalanceRow[], gap: number): ChartPin[] {
  const last = rows.length - 1
  if (last < 1) return []
  const pins: (ChartPin & { from: number })[] = []
  for (const trade of trades.filter((t) => t.at >= rows[0]!.time).sort((a, b) => a.at - b.at)) {
    // The points are evenly spaced, whatever the time between them, so a trade sits between the two it happened between.
    const next = rows.findIndex((row) => row.time >= trade.at)
    const at = next < 0 ? last : next === 0 ? 0 : next - 1 + (trade.at - rows[next - 1]!.time) / Math.max(1, rows[next]!.time - rows[next - 1]!.time)
    const [low, high] = [rows[Math.floor(at)]!, rows[Math.ceil(at)]!]
    const x = at / last
    const balance = low.balance + (high.balance - low.balance) * (at - Math.floor(at))
    const near = pins.at(-1)
    if (near && x - near.from < gap) Object.assign(near, { x, balance, trades: [trade, ...near.trades] })
    else pins.push({ from: x, x, balance, trades: [trade] })
  }
  return pins.map(({ x, balance, trades }) => ({ x, balance, trades }))
}
