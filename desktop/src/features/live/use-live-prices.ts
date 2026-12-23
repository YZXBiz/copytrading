import { useEffect, useMemo, useSyncExternalStore } from "react"
import { canQuote } from "@/features/account/quote"
import { readClock } from "@/lib/clock"
import { everyWhileVisible } from "@/lib/visible-interval"
import { TICK_MS, markPrice } from "./live"

// One set of live prices for the whole window: the list, the holdings and the pane show the same price for a stock, and it is asked for once.

/** Each watched stock ("account symbol") with its last live price and how many places show it. */
const watched = new Map<string, { price: number | null; shown: number }>()
const listeners = new Set<() => void>()
let version = 0
let stop: (() => void) | null = null

export const keyOf = (accountId: string, symbol: string) => `${accountId} ${symbol}`

function ask(key: string) {
  const [account_id, symbol] = key.split(" ") as [string, string]
  void window.copytrading.read.getQuote({ account_id, symbol }).then((result) => {
    const price = result.ok ? markPrice(result.value, readClock()) : null
    const entry = watched.get(key)
    if (!entry || price === null || price === entry.price) return
    entry.price = price
    version++
    listeners.forEach((listener) => listener())
  }, () => undefined)
}

/** Keeps these stocks' prices live until the returned function is called. */
export function watch(keys: string[]): () => void {
  for (const key of keys) {
    const entry = watched.get(key)
    if (entry) entry.shown++
    else {
      watched.set(key, { price: null, shown: 1 })
      if (stop) ask(key)
    }
  }
  stop ??= everyWhileVisible(() => watched.forEach((_, key) => ask(key)), TICK_MS)
  return () => {
    for (const key of keys) {
      const entry = watched.get(key)
      if (entry && --entry.shown === 0) watched.delete(key)
    }
    if (watched.size > 0) return
    stop?.()
    stop = null
  }
}

/** The last live price of a watched stock; null while there is none. */
export const livePrice = (key: string): number | null => watched.get(key)?.price ?? null

const subscribe = (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener))

/**
 * A live price for each stock, through one account's read keys, every 5 s while the window is visible. A failed or stale quote leaves
 * the last live price standing, and a stock with none shows the broker's own price.
 */
export function useLivePrices(accountId: string, symbols: string[]): Record<string, number> {
  const list = accountId ? [...new Set(symbols.filter(canQuote))].sort().join(",") : ""
  useEffect(() => (list ? watch(list.split(",").map((symbol) => keyOf(accountId, symbol))) : undefined), [accountId, list])
  const seen = useSyncExternalStore(subscribe, () => version)
  return useMemo(
    () => Object.fromEntries((list ? list.split(",") : []).flatMap((symbol) => {
      const price = livePrice(keyOf(accountId, symbol))
      return price === null ? [] : [[symbol, price]]
    })),
    [accountId, list, seen],
  )
}
