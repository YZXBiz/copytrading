import { useMemo } from "react"
import type { AccountOverview, HistoryRange } from "../../../../shared/contract"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import { Nothing } from "@/components/desk/Nothing"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import { money } from "@/lib/format"
import { RegionNote } from "../RegionNote"
import styles from "../account.module.css"
import { DEFAULT_RANGE, RANGES } from "./data"
import { formatWeekday } from "./format"
import { CallPin } from "./CallPin"
import { HistoryLine } from "./HistoryLine"
import { chartPins } from "./pins"
import { useBalance } from "./use-balance"
import { useTrades } from "./use-trades"

/** Trades closer than this share of the plot share one mark, so the logos never pile up. */
const PIN_GAP = 0.055
/** Further back than a month the marks would cover the line. */
const PINNED: HistoryRange[] = ["day", "week", "month"]

/** The account's balance: the figure, today's change, and its history as one line you can scrub, with each trade marked where it happened. */
export function BalanceHero({
  account,
  version,
  onRefresh,
}: {
  account: AccountOverview
  /** Changes when the page was told to read again. */
  version: number
  onRefresh: () => void
}) {
  const accountId = account.account_id
  const { selected, choose, point, setPoint, picked, history, shown, rows, values, range, loading, pending, showChart, tick, figure, direction, moved, when, asOf } = useBalance(account, version)

  const start = rows[0]?.time ?? null
  const trades = useTrades(accountId, start !== null && shown && PINNED.includes(shown.range) ? start : null, version)
  const pins = useMemo(() => (shown && PINNED.includes(shown.range) ? chartPins(trades, rows, PIN_GAP) : []), [trades, rows, shown])

  return (
    <section aria-labelledby="balance-title">
      <div className={styles.money}>
        <div>
          <h2 id="balance-title" className="sr-only">
            Balance
          </h2>
          <div className={styles.figure} aria-live="polite">
            {figure === null ? <span className={styles.muted}>No balance yet</span> : <AnimatedCounter value={Number(figure.toFixed(2))} prefix="$" decimals={2} />}
          </div>
          <div className={styles.changeLine}>
            {moved && (
              <span className={styles.moved} data-direction={direction}>
                {moved}
              </span>
            )}
            <span className={styles.muted}>{when || (asOf && `as of ${asOf}`)}</span>
          </div>
        </div>
        <SegmentedControl
          className={desk.track}
          label="Balance range"
          value={selected}
          onValueChange={choose}
          options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
        />
      </div>

      {loading && <Skeleton label="Loading balance history" lines={3} className={styles.chartSlot} />}
      {history.status === "error" && <RegionNote title="Balance history did not load" message={history.error} onRetry={history.retry} />}
      {!pending && history.status === "ready" && rows.length < 2 && (
        <Nothing
          title="No balance history for this range"
          description="The broker has not reported a balance for it yet."
          action={
            <Button type="button" variant="secondary" size="sm" onClick={() => (selected === DEFAULT_RANGE ? onRefresh() : choose(DEFAULT_RANGE))}>
              {selected === DEFAULT_RANGE ? "Try again" : "Show 1 month"}
            </Button>
          }
        />
      )}
      {showChart && (
        <HistoryLine
          values={values}
          date={(i) => tick(rows[i]!.key)}
          point={point}
          onPoint={setPoint}
          label={`Explore the balance history, ${range.name}`}
          says={(i) => `${money(rows[i]!.balance)}, ${formatWeekday(rows[i]!.time)}`}
          direction={direction === "up" || direction === "down" ? direction : undefined}
          endDot={!pins.some((pin) => pin.x > 1 - PIN_GAP / 2)}
          glide={picked.current}
          onGlided={() => {
            picked.current = false
          }}
        >
          {(top) => pins.map((pin) => <CallPin key={pin.trades.at(-1)!.sequence} pin={pin} top={top(pin.balance)} accountId={accountId} />)}
        </HistoryLine>
      )}
    </section>
  )
}
