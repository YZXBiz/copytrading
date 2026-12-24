import { useState } from "react"
import type { AccountOverview } from "../../shared/contract"
import { useToastStack } from "@/components/arc/toast-stack/toast-stack"
import { Glyph } from "@/components/desk/Glyph"
import { Nothing } from "@/components/desk/Nothing"
import { ControlNotes, useAccountControl } from "@/features/account/AccountControl"
import { AccountNotices } from "@/features/account/AccountNotices"
import { Figures } from "@/features/account/Figures"
import { sellable } from "@/features/account/Holdings"
import { sortHoldings } from "@/features/account/holdings-sort"
import { heldPositions } from "@/features/account/model"
import { PositionSparkline } from "@/features/account/PositionSparkline"
import { useBars } from "@/features/account/use-bars"
import { RegionNote } from "@/features/account/RegionNote"
import { RANGES } from "@/features/account/balance-panel/data"
import { useBalance } from "@/features/account/balance-panel/use-balance"
import { useCalls } from "@/features/activity/calls-store"
import { count } from "@/features/activity/replies"
import { useSkip } from "@/features/activity/use-answer"
import { liveRow } from "@/features/live/live"
import { useLivePrices } from "@/features/live/use-live-prices"
import { navigate } from "@/features/shell/route"
import { useCopyingSwitch } from "@/features/shell/use-copying-status"
import type { Desk } from "@/features/shell/use-desk"
import { stockHref } from "@/features/stock/stock-link"
import { SymbolMark } from "@/features/stock/TickerLink"
import { money, signedMoney } from "@/lib/format"
import { isCoin } from "@/lib/quantity"
import { useResult } from "@/lib/use-result"
import { Line, toneOf } from "./Line"
import { Choices, Said } from "./parts"
import { SellSheet, type SellTarget } from "./SellSheet"
import styles from "./phone.module.css"

/** "$2,700" large and ".08" quieter behind it. What was `made` carries its sign and color. */
export function Money({ value, made }: { value: number; made?: boolean }) {
  const [whole, cents] = (made ? signedMoney : money)(value).split(".")
  return (
    <div className={styles.money} data-tone={made ? toneOf(value) : undefined}>
      {whole}
      <span>.{cents}</span>
    </div>
  )
}

/** Which account the page shows, chosen with the phone's own menu, and whether copying is on: pressing that pauses or starts all of it, after the Mac asked. */
function Top({ account, desk }: { account: AccountOverview; desk: Desk }) {
  const { on, off, pending, press } = useCopyingSwitch(desk.copying)
  const { toast } = useToastStack()
  const change = async () => {
    const result = await press()
    if (!result.ok && !result.cancelled) toast({ type: "error", title: on ? "Copying did not pause" : "Copying did not start", description: result.error })
  }
  return (
    <header className={styles.top}>
      <h1>
        <span>{account.account_id}</span>
        <small>{account.environment === "live" ? "Live" : "Paper"}</small>
        {desk.live.length > 1 && (
          <>
            <Glyph name="down" size={14} />
            <select aria-label="Account" value={account.account_id} onChange={(event) => window.location.replace(`#/accounts/${encodeURIComponent(event.target.value)}`)}>
              {desk.live.map((a) => (
                <option key={a.account_id} value={a.account_id}>
                  {`${a.account_id}, ${a.environment}`}
                </option>
              ))}
            </select>
          </>
        )}
      </h1>
      <button type="button" className={styles.pill} disabled={pending || (!on && !off)} aria-busy={pending} aria-label={`${desk.copying.text}. ${on ? "Pause all copying" : "Start copying"}`} onClick={() => void change()}>
        {desk.copying.dot}
        {desk.copying.text}
      </button>
    </header>
  )
}

/** The call that waits, on top of the others that do. */
function Waiting() {
  const { waiting, nameOf } = useCalls()
  const skip = useSkip((id) => id !== null && navigate("activity", String(id)))
  const row = waiting[0]
  if (!row) return null
  return (
    <section className={styles.stack} data-more={Math.min(2, waiting.length - 1)} aria-label="Waiting for you">
      <div>
        <Said guru={nameOf(row.guruId)} at={row.post.source_at}>
          <em>{waiting.length} waiting</em>
        </Said>
        <h2>{row.title}</h2>
        <div className={styles.pair2}>
          <button type="button" className={styles.solid} onClick={() => navigate("activity", String(row.id))}>
            Review
          </button>
          <button type="button" className={styles.soft} onClick={() => skip(row)}>
            Skip
          </button>
        </div>
      </div>
    </section>
  )
}

function Account({ account, desk }: { account: AccountOverview; desk: Desk }) {
  const id = account.account_id
  const [version, setVersion] = useState(0)
  const [selling, setSelling] = useState<SellTarget | null>(null)
  const balance = useBalance(account, version)
  const limits = useResult(() => window.copytrading.read.getLimits({ account_id: id }), id, 15_000)
  const status = useResult(() => window.copytrading.read.getStatus(), id, 5000)
  const changed = () => {
    desk.accounts.retry()
    desk.copying.reload()
    limits.retry()
    status.retry()
    setVersion((v) => v + 1)
  }
  const control = useAccountControl(account, status, changed)
  const held = sortHoldings(heldPositions(account), "value")
  const symbols = held.map((p) => p.symbol)
  const prices = useLivePrices(id, symbols)
  const bars = useBars(id, symbols)
  const press = (
    <button
      type="button"
      className={control.copying ? styles.soft : styles.solid}
      disabled={control.pending || status.status !== "ready" || control.blocked !== null}
      aria-busy={control.pending}
      onClick={() => void control.control(control.copying ? "pause" : "resume")}
    >
      {control.copying ? "Pause buys in this account" : control.runs ? "Resume buys" : "Start copying"}
    </button>
  )

  return (
    <div className={styles.scroll}>
      <Top account={account} desk={desk} />
      <section aria-label="Balance">
        <div className={styles.hero}>
          {balance.figure === null ? <p>No balance yet</p> : <Money value={balance.figure} />}
          <p>
            {balance.moved && <b data-tone={balance.direction}>{balance.moved}</b>} {desk.copying.away && balance.asOf ? `as of ${balance.asOf}` : balance.when}
          </p>
        </div>
        {balance.history.status === "error" ? (
          <div className={styles.notes}>
            <RegionNote title="Balance history did not load" message={balance.history.error} onRetry={balance.history.retry} />
          </div>
        ) : (
          <Line values={balance.showChart ? balance.values : []} tone={balance.direction} label={`Balance, ${balance.range.name}`} point={balance.point} onPoint={balance.setPoint} />
        )}
        <Choices label="Balance range" value={balance.selected} options={RANGES} onChange={balance.choose} />
      </section>
      <div className={styles.notes}>
        <ControlNotes control={control} saved={false} />
        <AccountNotices account={account} status={status.status === "ready" ? status.data : null} onResolved={changed} />
        {!control.copying && status.status === "ready" && press}
      </div>
      <Waiting />
      <section aria-label="Holdings">
        <h2 className={styles.title}>Holdings</h2>
        {held.length === 0 && <Nothing title="No stocks bought yet" description="Shares CopyTrading buys show up here." />}
        {held.map((position) => {
          const row = liveRow(position, prices[position.symbol] ?? null)
          const lots = sellable(position)
          return (
            // The browser's own sideways scroll is the swipe: the stock stays put, its worth moves over, and Sell comes in.
            <div key={position.symbol} className={styles.swipe}>
              <a className={styles.row} href={stockHref(position.symbol, id)}>
                <span className={styles.who}>
                  <SymbolMark symbol={position.symbol} size={40} />
                  <span className={styles.main}>
                    <b>{position.symbol}</b>
                    <small>{`${count(Number(position.owned_qty))} ${isCoin(position.symbol) ? "coins" : "shares"}`}</small>
                  </span>
                </span>
                <PositionSparkline bars={bars[position.symbol]} />
                <span className={styles.side}>
                  <b>{row.value === null ? "No price" : money(row.value)}</b>
                  {row.gain !== null && <small data-tone={toneOf(row.gain)}>{signedMoney(row.gain)}</small>}
                </span>
              </a>
              {lots.length > 0 && (
                <button
                  type="button"
                  aria-label={`Sell ${position.symbol}`}
                  onClick={(event) => {
                    event.currentTarget.parentElement!.scrollTo({ left: 0, behavior: "smooth" })
                    setSelling({ accountId: id, symbol: position.symbol, lots, lot: lots[0]!, price: position.current_price })
                  }}
                >
                  Sell
                </button>
              )}
              {lots.length > 0 && <i />}
            </div>
          )
        })}
      </section>
      <section className={styles.foot} aria-label="Cash and limits">
        <Figures account={account} limits={limits.status === "ready" ? limits.data : null} />
        {control.copying && press}
      </section>
      {selling && (
        <SellSheet
          target={selling}
          onClose={() => {
            setSelling(null)
            changed()
          }}
        />
      )}
    </div>
  )
}

/** What the account is worth, the call that waits, and what is held. */
export function Home({ id, desk }: { id: string | null; desk: Desk }) {
  const { accounts, live } = desk
  if (accounts.status === "error") return <div className={styles.alone}><RegionNote title="Accounts did not load" message={accounts.error} onRetry={accounts.retry} /></div>
  if (accounts.status === "loading") return <div className={styles.alone} role="status">Loading your accounts</div>
  const account = live.find((a) => a.account_id === id) ?? live[0]
  if (!account) return <div className={styles.alone}><Nothing title="No accounts yet" description="Set up CopyTrading on your Mac first. Your accounts show up here." /></div>
  return <Account key={account.account_id} account={account} desk={desk} />
}
