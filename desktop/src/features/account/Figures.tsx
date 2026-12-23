import type { AccountOverview } from "../../../shared/contract"
import { money } from "@/lib/format"
import styles from "./account.module.css"

const figure = (text: string | null | undefined) => (text == null || text === "" || !Number.isFinite(Number(text)) ? "No figure yet" : money(text))

/** What the balance is made of, on one quiet line under its chart: cash, buying power and what CopyTrading has invested. */
export function Figures({ account }: { account: AccountOverview }) {
  const { balance, pending_orders: waiting } = account
  return (
    <dl className={styles.figures}>
      <div>
        <dt>Cash</dt>
        <dd>{figure(balance?.cash)}</dd>
      </div>
      <div>
        <dt>{Number(balance?.buying_power) > Number(balance?.equity) ? "Buying power, with margin" : "Buying power"}</dt>
        <dd>{figure(balance?.buying_power)}</dd>
      </div>
      <div>
        <dt>Invested by CopyTrading</dt>
        <dd>{figure(account.total_exposure_usd ?? "0")}</dd>
      </div>
      {waiting ? (
        <div>
          <dt>Open orders</dt>
          <dd>{waiting}</dd>
        </div>
      ) : null}
    </dl>
  )
}
