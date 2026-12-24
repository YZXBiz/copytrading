import type { GuruPerformance } from "../../../shared/contract"
import { Meter } from "@/components/desk/Meter"
import page from "@/features/account/account.module.css"
import { stockHref } from "@/features/stock/stock-link"
import { money, monthDay, signedMoney } from "@/lib/format"
import type { Holdings, Stats } from "./model"

const direction = (n: number) => (Math.abs(n) < 0.005 ? undefined : n < 0 ? "down" : "up")

/** The guru in figures: today's posts, how many sales made money, what is held of theirs, and their best and worst call. A figure that is not read yet is left out, never shown as a zero. */
export function GuruFacts({ stats, performance, holdings, accountId }: { stats: Stats; performance: GuruPerformance | null; holdings: Holdings | null | undefined; accountId: string }) {
  const closed = performance?.closed_trades ?? 0
  const call = (name: string, of: GuruPerformance["best"]) =>
    of && (
      <div title={[monthDay(`${of.closed_on}T12:00:00Z`), of.excerpt].filter(Boolean).join(": ")}>
        <dt>{name}</dt>
        <dd>
          <a href={stockHref(of.symbol, accountId)}>{of.symbol}</a> <b className={page.moved} data-direction={direction(Number(of.profit_usd))}>{signedMoney(of.profit_usd)}</b>
        </dd>
      </div>
    )
  return (
    <dl className={page.facts}>
      {stats.postsToday !== null && (
        <div title={stats.tradedToday === null ? undefined : `${stats.tradedToday} copied, ${stats.waiting} waiting`}>
          <dt>Posts today</dt>
          <dd>
            <b>{stats.postsToday}</b>
          </dd>
        </div>
      )}
      {performance && closed > 0 && (
        <div>
          <dt>Winning sales</dt>
          <dd>
            <b>{performance.winning_trades} of {closed}</b>
          </dd>
          <Meter used={performance.winning_trades} of={closed} />
        </div>
      )}
      {holdings && (
        <div>
          <dt>Held now</dt>
          <dd>
            <b>{money(holdings.cost + holdings.gain)}</b> <span className={page.moved} data-direction={direction(holdings.gain)}>{signedMoney(holdings.gain)}</span>
          </dd>
        </div>
      )}
      {performance && call("Best call", performance.best)}
      {performance && call("Worst call", performance.worst)}
      {performance && performance.unmatched_sells > 0 && (
        <div title="These sales could not be matched to the buys they closed, so they are left out of what was made.">
          <dt>Sales left out</dt>
          <dd>
            <b>{performance.unmatched_sells}</b>
          </dd>
        </div>
      )}
    </dl>
  )
}
