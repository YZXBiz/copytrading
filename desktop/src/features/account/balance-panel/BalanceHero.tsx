import { useId, useMemo, useRef, useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import type { AccountOverview, HistoryRange } from "../../../../shared/contract"
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter"
import { Button } from "@/components/arc/button/button"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import { motionTokens } from "@/components/arc/lib/motion-tokens"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { dateTime, monthDay, timeOfDay } from "@/lib/format"
import { useResult } from "@/lib/use-result"
import { balanceAxis } from "../balance-axis"
import { RegionNote } from "../RegionNote"
import { dayChange } from "../model"
import styles from "../account.module.css"
import { DEFAULT_RANGE, RANGES } from "./data"
import { formatSignedPercent, formatSignedUsd, formatUsd, formatWeekday } from "./format"
import { CallPin } from "./CallPin"
import { chartPins } from "./pins"
import { type BalanceRow, balanceRows, rangeStats, withLive } from "./range-view"
import { useTrades } from "./use-trades"

/** The plot's own units; the line keeps its width however they stretch. */
const SIZE = 1000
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
  const reduced = useReducedMotion()
  const fill = useId()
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
  const axis = useMemo(() => (rows.length >= 2 ? balanceAxis(rows.map((r) => r.balance)) : null), [rows])
  const tick = (key: string) => (shown?.range === "day" ? timeOfDay(key) : monthDay(key))

  const change = dayChange(account)
  const scrubbed = point !== null ? rows[point] : undefined
  const figure = scrubbed ? scrubbed.balance : balance ? Number(balance.equity) : null

  const x = (i: number) => (i / (rows.length - 1)) * SIZE
  const y = (value: number) => (1 - (value - axis!.domain[0]) / Math.max(1e-9, axis!.domain[1] - axis!.domain[0])) * SIZE
  const points = stats && axis ? rows.map((row, i) => `${x(i).toFixed(1)},${y(row.balance).toFixed(1)}`).join(" ") : ""
  const area = `0,${SIZE} ${points} ${SIZE},${SIZE}`
  const transition = picked.current && !reduced ? motionTokens.spring.smooth : { duration: 0 }
  const showChart = stats && axis && (!pending || switching) && history.status !== "error"
  // The line under the figure follows the range: the week's or month's return up to now, today's for 1D, the point's while scrubbing.
  const ranged = !scrubbed && stats && range.value !== "day"
  const move = scrubbed ? { amount: scrubbed.sinceStart, ratio: scrubbed.sinceStartRatio } : ranged ? { amount: stats.change, ratio: stats.changeRatio } : change ? { amount: change.amount, ratio: change.fraction } : null
  const moved = move?.amount ?? 0
  const direction = (amount: number) => (amount < 0 ? "down" : amount > 0 ? "up" : "flat")

  const start = rows[0]?.time ?? null
  const trades = useTrades(accountId, start !== null && shown && PINNED.includes(shown.range) ? start : null, version)
  const pins = useMemo(() => (shown && PINNED.includes(shown.range) ? chartPins(trades, rows, PIN_GAP) : []), [trades, rows, shown])
  // Five dates under the line, each once: a short range can say the same day twice.
  const dates = showChart ? [0, 1, 2, 3, 4].map((n) => Math.round((n / 4) * (rows.length - 1))).map((at) => ({ at, text: tick(rows[at]!.key) })).filter((d, i, all) => i === 0 || d.text !== all[i - 1]!.text) : []

  return (
    <section className={styles.balance} aria-labelledby="balance-title">
      <div className={styles.balanceTop}>
        <div className={styles.balanceFigure}>
          <h2 id="balance-title" className="sr-only">
            Balance
          </h2>
          <div className={styles.balanceValue} aria-live="polite">
            {figure === null ? <span className={styles.muted}>No balance yet</span> : <AnimatedCounter value={Number(figure.toFixed(2))} prefix="$" decimals={2} />}
          </div>
          <div className={styles.changeLine}>
            {move && (
              <span className={styles.change} data-direction={direction(moved)}>
                {`${formatSignedUsd(moved)} (${formatSignedPercent(move.ratio)})`}
              </span>
            )}
            <span className={styles.muted}>{scrubbed ? `by ${formatWeekday(scrubbed.time)}` : move && balance ? `${ranged ? range.name : "today"}, as of ${new Date(balance.observed_at).toDateString() === new Date().toDateString() ? timeOfDay(balance.observed_at) : dateTime(balance.observed_at)}` : ""}</span>
          </div>
        </div>
        <SegmentedControl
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
        <EmptyState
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
        <div className={styles.chart} data-direction={direction(stats.change)}>
          <div className={styles.plot} onPointerLeave={() => setPoint(null)}>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} preserveAspectRatio="none" aria-hidden="true">
              <linearGradient id={fill} x2="0" y2="1">
                <stop stopColor="var(--tone)" style={{ stopOpacity: "var(--fill)" }} />
                <stop offset=".95" stopColor="var(--tone)" stopOpacity="0" />
              </linearGradient>
              {axis.ticks.map((value) => (
                <line key={value} className={styles.chartGuide} x1="0" x2={SIZE} y1={y(value)} y2={y(value)} vectorEffect="non-scaling-stroke" />
              ))}
              <motion.polygon points={area} fill={`url(#${fill})`} initial={false} animate={{ points: area }} transition={transition} />
              <motion.polyline
                points={points}
                fill="none"
                stroke="var(--tone)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                strokeLinecap="round"
                initial={false}
                animate={{ points }}
                transition={transition}
                onAnimationComplete={() => {
                  picked.current = false
                }}
              />
              {scrubbed && point !== null && <line x1={x(point)} x2={x(point)} y1="0" y2={SIZE} stroke="var(--border-strong)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
            </svg>
            <span className={styles.chartDot} data-live={!scrubbed || undefined} style={{ left: `${x(point ?? rows.length - 1) / 10}%`, top: `${y(rows[point ?? rows.length - 1]!.balance) / 10}%` }} aria-hidden="true" />
            <input
              className={styles.chartScrubber}
              type="range"
              min="0"
              max={rows.length - 1}
              value={point ?? rows.length - 1}
              aria-label={`Explore the balance history, ${range.name}`}
              aria-valuetext={`${formatUsd(rows[point ?? rows.length - 1]!.balance)}, ${formatWeekday(rows[point ?? rows.length - 1]!.time)}`}
              onChange={(event) => setPoint(Number(event.target.value))}
              onBlur={() => setPoint(null)}
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse") return
                const bounds = event.currentTarget.getBoundingClientRect()
                setPoint(Math.max(0, Math.min(rows.length - 1, Math.round(((event.clientX - bounds.left) / bounds.width) * (rows.length - 1)))))
              }}
            />
            {pins.map((pin) => (
              <CallPin key={pin.trades.at(-1)!.sequence} pin={pin} top={y(pin.balance) / 10} accountId={accountId} />
            ))}
          </div>
          <div className={styles.chartValues} aria-hidden="true">
            {axis.ticks.map((value) => (
              <span key={value} style={{ top: `${y(value) / 10}%` }}>
                {value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: axis.digits, maximumFractionDigits: axis.digits })}
              </span>
            ))}
          </div>
          <div className={styles.chartDates} aria-hidden="true">
            {dates.map(({ at, text }) => (
              <span key={at} style={{ left: `${x(at) / 10}%` }}>
                {text}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
