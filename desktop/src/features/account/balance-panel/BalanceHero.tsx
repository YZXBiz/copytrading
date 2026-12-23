import { useMemo, useRef, useState } from "react"
import type { AccountOverview, HistoryRange } from "../../../../shared/contract"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import { Nothing } from "@/components/desk/Nothing"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import { dateTime, money, monthDay, percent, signedMoney, timeOfDay } from "@/lib/format"
import { useResult } from "@/lib/use-result"
import { RegionNote } from "../RegionNote"
import { dayChange } from "../model"
import styles from "../account.module.css"
import { DEFAULT_RANGE, RANGES } from "./data"
import { formatWeekday } from "./format"
import { CallPin } from "./CallPin"
import { HistoryLine } from "./HistoryLine"
import { chartPins } from "./pins"
import { type BalanceRow, balanceRows, rangeStats, withLive } from "./range-view"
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
  const [selected, setSelected] = useState<HistoryRange>(DEFAULT_RANGE)
  const [point, setPoint] = useState<number | null>(null)
  // The line glides only when the owner picked another range, never when a read brings new points.
  const picked = useRef(false)

  // The reply carries its own range: a change of range renders once with the old reply still in hand.
  const history = useResult(
    async () => {
      const result = await window.copytrading.read.getEquityHistory({ account_id: accountId, range: selected })
      return result.ok ? { ok: true as const, value: { range: selected, history: result.value } } : result
    },
    `${accountId}:${selected}:${version}`,
    60_000,
  )
  const data = history.status === "ready" ? history.data : null
  const balance = account.balance
  const liveAt = balance?.observed_at
  const liveEquity = balance ? Number(balance.equity) : null
  // Stable between the page's own re-renders: new rows would redraw the line.
  const read = useMemo(
    () =>
      data?.history
        ? {
            range: data.range,
            rows: balanceRows(
              withLive(
                data.history.points.map((p) => ({ at: p.at, equity: Number(p.equity) })),
                liveAt && liveEquity !== null ? { at: liveAt, equity: liveEquity } : null,
              ),
            ),
          }
        : null,
    [data, liveAt, liveEquity],
  )
  // A new range keeps drawing the last one until its points land, so the line morphs instead of being redrawn.
  const last = useRef(read)
  if (read) last.current = read
  const pending = history.status === "loading" || (data !== null && data.range !== selected)
  const shown = pending ? last.current : read
  const rows: BalanceRow[] = shown?.rows ?? []
  const switching = pending && shown !== null
  const stats = rows.length >= 2 ? rangeStats(rows) : null
  const range = RANGES.find((r) => r.value === (shown?.range ?? selected))!
  const values = useMemo(() => rows.map((r) => r.balance), [rows])
  const tick = (key: string) => (shown?.range === "day" ? timeOfDay(key) : monthDay(key))

  const change = dayChange(account)
  const scrubbed = point !== null ? rows[point] : undefined
  const figure = scrubbed ? scrubbed.balance : balance ? Number(balance.equity) : null

  const showChart = stats && (!pending || switching) && history.status !== "error"
  // The line under the figure follows the range: the week's or month's return up to now, today's for 1D, the point's while scrubbing.
  const ranged = !scrubbed && stats && range.value !== "day"
  const move = scrubbed ? { amount: scrubbed.sinceStart, ratio: scrubbed.sinceStartRatio } : ranged ? { amount: stats.change, ratio: stats.changeRatio } : change ? { amount: change.amount, ratio: change.fraction } : null
  const moved = move?.amount ?? 0
  const direction = (amount: number) => (amount < 0 ? "down" : amount > 0 ? "up" : "flat")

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
            {move && (
              <span className={styles.moved} data-direction={direction(moved)}>
                {`${signedMoney(moved)} (${percent(Math.abs(move.ratio), 2)})`}
              </span>
            )}
            <span className={styles.muted}>{scrubbed ? `by ${formatWeekday(scrubbed.time)}` : move && balance ? `${ranged ? range.name : "today"}, as of ${new Date(balance.observed_at).toDateString() === new Date().toDateString() ? timeOfDay(balance.observed_at) : dateTime(balance.observed_at)}` : ""}</span>
          </div>
        </div>
        <SegmentedControl
          className={desk.track}
          label="Balance range"
          value={selected}
          onValueChange={(value) => {
            picked.current = true
            setPoint(null)
            setSelected(value as HistoryRange)
          }}
          options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
        />
      </div>

      {pending && !switching && <Skeleton label="Loading balance history" lines={3} className={styles.chartSlot} />}
      {history.status === "error" && <RegionNote title="Balance history did not load" message={history.error} onRetry={history.retry} />}
      {!pending && history.status === "ready" && rows.length < 2 && (
        <Nothing
          title="No balance history for this range"
          description="The broker has not reported a balance for it yet."
          action={
            <Button type="button" variant="secondary" size="sm" onClick={() => (selected === DEFAULT_RANGE ? onRefresh() : setSelected(DEFAULT_RANGE))}>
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
