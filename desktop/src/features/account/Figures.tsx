import type { AccountLimits, AccountOverview } from "../../../shared/contract"
import { Meter } from "@/components/desk/Meter"
import { money } from "@/lib/format"
import { dollars } from "@/lib/quantity"
import styles from "./account.module.css"

/** What the balance is made of, and how much of each limit is used. */
export function Figures({ account, limits }: { account: AccountOverview; limits: AccountLimits | null }) {
  const { balance, pending_orders: waiting } = account
  const lost = Math.max(0, -Number(balance?.day_change_usd ?? 0))
  const invested = Number(account.total_exposure_usd ?? 0)
  const cap = (usd: number) => (usd > 0 ? ` of\u00a0${dollars(String(usd))}` : "")
  const over = (used: number, usd: number | undefined) => (usd !== undefined && usd > 0 && used >= usd ? "" : undefined)
  return (
    <dl className={styles.facts}>
      <div title={balance ? `Buying power ${money(balance.buying_power)}${Number(balance.buying_power) > Number(balance.equity) ? ", with margin" : ""}` : undefined}>
        <dt>Cash</dt>
        <dd>
          <b>{balance ? money(balance.cash) : "No figure yet"}</b>
        </dd>
      </div>
      <div data-over={over(invested, limits?.max_total_usd)} title="What CopyTrading has invested, and the most your limits let it">
        <dt>Invested</dt>
        <dd>
          <b>{money(invested)}</b>
          {limits && cap(limits.max_total_usd)}
        </dd>
        {limits && limits.max_total_usd > 0 && <Meter used={invested} of={limits.max_total_usd} />}
      </div>
      {limits && lost > 0 && (
        <div data-over={over(lost, limits.daily_loss_cap_usd)} title="Today's loss, and where new buys stop">
          <dt>Lost today</dt>
          <dd>
            <b>{money(lost)}</b>
            {cap(limits.daily_loss_cap_usd)}
          </dd>
          {limits.daily_loss_cap_usd > 0 && <Meter used={lost} of={limits.daily_loss_cap_usd} />}
        </div>
      )}
      {limits && (
        <div title="What one full position buys">
          <dt>Full position</dt>
          <dd>
            <b>{dollars(String(limits.full_position_usd))}</b>
          </dd>
        </div>
      )}
      {waiting ? (
        <div>
          <dt>Open orders</dt>
          <dd>
            <b>{waiting}</b>
          </dd>
        </div>
      ) : null}
    </dl>
  )
}
