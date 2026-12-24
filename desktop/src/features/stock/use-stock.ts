import { useMemo } from "react"
import type { AccountOverview, DailyRange, Position, SourceActivity } from "../../../shared/contract"
import { suggestedCalls } from "@/features/account/waiting"
import { useCalls } from "@/features/activity/calls-store"
import { liveRow } from "@/features/live/live"
import { useLivePrices } from "@/features/live/use-live-prices"
import { useResult } from "@/lib/use-result"
import { sessionOf, toCandles } from "./candles"

/** The engine caches daily bars for five minutes, so asking more often only repeats its answer. */
const BARS_MS = 300_000

/** Whether a post is about this stock: a call or a stop on it, or an order placed for it. */
const namesStock = (post: SourceActivity, symbol: string) =>
  [...suggestedCalls(post), ...post.instructions, ...(post.stops ?? []), ...post.destinations.flatMap((d) => d.orders ?? [])].some((call) => call.symbol === symbol)

/** A stock through one account: its daily bars and price, what is held of it, and the calls that named it. */
export function useStock(symbol: string, account: AccountOverview, range: DailyRange) {
  const accountId = account.account_id
  const { rows } = useCalls()
  const bars = useResult(() => window.copytrading.read.getDailyBars({ account_id: accountId, symbol, range }), `${accountId}:${symbol}:${range}`, BARS_MS)
  const limits = useResult(() => window.copytrading.read.getLimits({ account_id: accountId }), accountId, 60_000)
  const prices = useLivePrices(accountId, [symbol])

  const candles = useMemo(() => (bars.status === "ready" ? toCandles(bars.data) : []), [bars])
  const session = sessionOf(candles)
  const position: Position | undefined = account.positions.find((p) => p.symbol === symbol)
  const live = prices[symbol] ?? null
  const read = live ?? session?.close ?? (position?.current_price ? Number(position.current_price) : null)
  // A quote's midpoint can fall on a half cent ($40.425): rounded once here, the header and the chart cannot round it two ways.
  const price = read === null ? null : Number(read.toFixed(2))
  const change = price !== null && session ? price - session.previousClose : null
  const guru = limits.status === "ready" && limits.data ? limits.data.guru : null
  const held = position && Number(position.market_value ?? 0) >= 0.01 ? liveRow(position, live) : null
  const calls = useMemo(() => rows?.filter((r) => r.accounts.includes(accountId) && namesStock(r.post, symbol)) ?? null, [rows, accountId, symbol])
  return { bars, candles, session, position, read, price, change, guru, held, calls }
}
