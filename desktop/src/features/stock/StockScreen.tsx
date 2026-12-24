import { useState } from "react"
import type { AccountOverview, AccountOverviewPage, DailyRange } from "../../../shared/contract"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import { Nothing } from "@/components/desk/Nothing"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import page from "@/features/account/account.module.css"
import { parseDec } from "@/features/account/decimal"
import { type LotSaleTarget, LotSaleSheet } from "@/features/account/LotSaleSheet"
import { RegionNote } from "@/features/account/RegionNote"
import { stopLine } from "@/features/account/stops"
import { CallLines } from "@/features/activity/CallLines"
import { OlderCalls } from "@/features/activity/OlderCalls"
import { count } from "@/features/activity/replies"
import { href } from "@/features/shell/route"
import { money, percent, signedMoney } from "@/lib/format"
import { isCoin, sharesText } from "@/lib/quantity"
import type { Loaded } from "@/lib/use-result"
import { type ChartData, StockChart } from "./StockChart"
import { StockLots } from "./StockLots"
import { SymbolMark } from "./TickerLink"
import { accountOfHash } from "./stock-link"
import { useStock } from "./use-stock"

function StockPage({ symbol, account, onRefresh }: { symbol: string; account: AccountOverview; onRefresh: () => void }) {
  const accountId = account.account_id
  const [range, setRange] = useState<DailyRange>("six_months")
  const [sale, setSale] = useState<LotSaleTarget | null>(null)
  const { bars, candles, session, position, read, price, change, guru, held, calls } = useStock(symbol, account, range)
  const data: ChartData = bars.status === "ready" ? { status: "ready", candles, lastAt: bars.data[bars.data.length - 1]?.at ?? "" } : bars.status === "error" ? { status: "error", error: bars.error, retry: bars.retry } : { status: "loading" }

  return (
    <>
      <header className={desk.bar}>
        <SymbolMark symbol={symbol} size={20} />
        <h1>{symbol}</h1>
        <a className={page.about} href={href("accounts", accountId)}>
          {`in ${[accountId, account.environment].filter(Boolean).join(", ")}`}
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
