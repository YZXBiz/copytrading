import { useLivePrices } from "@/features/live/use-live-prices"
import { useResult } from "@/lib/use-result"
import { type CallRow, callPrice } from "./call-rows"
import { useCalls } from "./calls-store"
import { callIndex, dailyPoints, rangeFor, sessionPoints } from "./price-around"

/** The price a call named, the price now, how far apart they are, and the line between them. */
export function useCallPrice(row: CallRow, symbol: string) {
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
  const line = price !== null && past.length > 0 ? [...past, { at: now.getTime(), value: price }] : []
  const moved = named && !named.stop && price !== null ? price / named.price - 1 : null
  return { named, price, moved, line, at: callIndex(line, post) }
}
