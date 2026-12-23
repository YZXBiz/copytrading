import { useMemo, useState } from "react"
import type { AccountOverview, AccountOverviewPage, DailyRange, Position, SourceActivity } from "../../../shared/contract"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import { Nothing } from "@/components/desk/Nothing"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import { suggestedCalls } from "@/features/account/waiting"
import page from "@/features/account/account.module.css"
import { parseDec } from "@/features/account/decimal"
import { type LotSaleTarget, LotSaleSheet } from "@/features/account/LotSaleSheet"
import { RegionNote } from "@/features/account/RegionNote"
import { stopLine } from "@/features/account/stops"
import { CallLines } from "@/features/activity/CallLines"
import { useCalls } from "@/features/activity/calls-store"
import { OlderCalls } from "@/features/activity/OlderCalls"
import { count } from "@/features/activity/replies"
import { liveRow } from "@/features/live/live"
import { useLivePrices } from "@/features/live/use-live-prices"
import { href } from "@/features/shell/route"
import { money, percent, signedMoney } from "@/lib/format"
import { isCoin, sharesText } from "@/lib/quantity"
import { type Loaded, useResult } from "@/lib/use-result"
import { type ChartData, StockChart } from "./StockChart"
import { StockLots } from "./StockLots"
import { SymbolMark } from "./TickerLink"
import { accountOfHash } from "./stock-link"
import { sessionOf, toCandles } from "./candles"

/** The engine caches daily bars for five minutes, so asking more often only repeats its answer. */
const BARS_MS = 300_000

/** Whether a post is about this stock: a call or a stop on it, or an order placed for it. */
const namesStock = (post: SourceActivity, symbol: string) =>
  [...suggestedCalls(post), ...post.instructions, ...(post.stops ?? []), ...post.destinations.flatMap((d) => d.orders ?? [])].some((call) => call.symbol === symbol)

function StockPage({ symbol, account, onRefresh }: { symbol: string; account: AccountOverview; onRefresh: () => void }) {
  const accountId = account.account_id
  const [range, setRange] = useState<DailyRange>("six_months")
  const [sale, setSale] = useState<LotSaleTarget | null>(null)
  const { rows } = useCalls()
  const bars = useResult(() => window.copytrading.read.getDailyBars({ account_id: accountId, symbol, range }), `${accountId}:${symbol}:${range}`, BARS_MS)
  const limits = useResult(() => window.copytrading.read.getLimits({ account_id: accountId }), accountId, 60_000)
  const prices = useLivePrices(accountId, [symbol])

  const candles = useMemo(() => (bars.status === "ready" ? toCandles(bars.data) : []), [bars])
  const data: ChartData = bars.status === "ready" ? { status: "ready", candles, lastAt: bars.data[bars.data.length - 1]?.at ?? "" } : bars.status === "error" ? { status: "error", error: bars.error, retry: bars.retry } : { status: "loading" }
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

  return (
    <>
      <header className={desk.bar}>
        <SymbolMark symbol={symbol} size={20} />
        <h1>{symbol}</h1>
        <a className={page.about} href={href("accounts", accountId)}>
          {`in ${accountId}${account.environment === "live" ? ", live" : ""}`}
        </a>
      </header>
      <div className={desk.scroll}>
        <div className={page.money}>
          <div>
            <div className={page.figure}>{price === null ? <span className={page.muted}>No price</span> : <AnimatedCounter value={price} prefix="$" decimals={2} />}</div>
            <div className={page.changeLine}>
              {change !== null && session && (
                <>
                  <span className={page.moved} data-direction={Math.abs(change) < 0.005 ? undefined : change < 0 ? "down" : "up"}>
                    {`${signedMoney(change)} (${percent(Math.abs(change / session.previousClose), 2)})`}
                  </span>
                  <span>today</span>
                </>
              )}
            </div>
          </div>
        </div>
        {/* The chart's price tag and readout take the header's rounded price, so the page shows one price. The day's open, high and low are in the chart's readout. */}
        <StockChart symbol={symbol} data={data} range={range} onRangeChange={setRange} live={price} />
        <dl className={page.facts}>
          {held && position ? (
            <>
              <div>
                <dt>You hold</dt>
                <dd>
                  <b title={sharesText(parseDec(position.owned_qty) ?? 0n, symbol)}>{`${count(Number(position.owned_qty))} ${isCoin(symbol) ? "coins" : "shares"}`}</b>
                </dd>
              </div>
              <div>
                <dt>Worth</dt>
                <dd>
                  <b>{money(held.value)}</b>
                </dd>
              </div>
              {held.gain !== null && (
                <div>
                  <dt>Gain</dt>
                  <dd>
                    <b className={page.moved} data-direction={Math.abs(held.gain) < 0.005 ? undefined : held.gain < 0 ? "down" : "up"}>
                      {signedMoney(held.gain)}
                    </b>
                  </dd>
                </div>
              )}
              {stopLine(position) && <div>{stopLine(position)}</div>}
            </>
          ) : (
            <div>{`${accountId} doesn't hold any`}</div>
          )}
        </dl>
        <StockLots
          symbol={symbol}
          position={position}
          price={read}
          onSell={(lot) => setSale({ accountId, environment: account.environment, symbol, lot, guruName: guru, currentPrice: position?.current_price ?? null })}
        />
        {calls && calls.length > 0 && <CallLines rows={calls} account={accountId} list={`${accountId}:${symbol}`} />}
        <OlderCalls />
      </div>
      {sale && (
        <LotSaleSheet
          target={sale}
          onClose={() => {
            setSale(null)
            onRefresh()
          }}
        />
      )}
    </>
  )
}

/** A stock's page, `#/stock/<SYMBOL>`: its price and daily chart, what you hold of it and what the guru said about it, through one account. */
export function StockScreen({ symbol, accounts, onRefresh }: { symbol: string | null; accounts: Loaded<AccountOverviewPage> & { retry: () => void }; onRefresh: () => void }) {
  if (!symbol) return <div className={page.alone}><Nothing title="No stock chosen" description="Press a holding or a ticker to open its page." /></div>
  if (accounts.status === "loading") return <div className={page.alone}><Skeleton label={`Loading ${symbol}`} lines={6} /></div>
  if (accounts.status === "error") return <div className={page.alone}><RegionNote title="Accounts did not load" message={accounts.error} onRetry={accounts.retry} /></div>
  const items = accounts.data.items
  const named = accountOfHash(window.location.hash)
  // The account the link names, else the one that holds the stock, else the first.
  const account = items.find((a) => a.account_id === named) ?? items.find((a) => a.positions.some((p) => p.symbol === symbol)) ?? items[0]
  if (!account) {
    return (
      <div className={page.alone}>
        <Nothing
          title="No accounts yet"
          description="A stock's prices are read through an account."
          action={
            <Button type="button" onClick={() => (window.location.hash = href("settings", "connections"))}>
              Open Connections
            </Button>
          }
        />
      </div>
    )
  }
  return <StockPage key={`${account.account_id}:${symbol}`} symbol={symbol} account={account} onRefresh={onRefresh} />
}
