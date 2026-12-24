import { useMemo, useState } from "react"
import type { GuruPerformance } from "../../../shared/contract"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import desk from "@/components/desk/desk.module.css"
import page from "@/features/account/account.module.css"
import { HistoryLine } from "@/features/account/balance-panel/HistoryLine"
import { RegionNote } from "@/features/account/RegionNote"
import { monthDay, signedMoney } from "@/lib/format"
import type { Loaded } from "@/lib/use-result"
import { DayBars, fewDays } from "./DayBars"
import { TREND_RANGES, type TrendRange, trendRows } from "./model"

const day = (key: string) => monthDay(`${key}T12:00:00Z`)
const direction = (n: number) => (Math.abs(n) < 0.005 ? undefined : n < 0 ? "down" : "up")

/** What the guru's sales made so far, and how it got there: a bar a day while there are few, then a line against break-even. */
export function GuruMade({ performance, now }: { performance: Loaded<GuruPerformance> & { retry: () => void }; now: Date }) {
  const [range, setRange] = useState<TrendRange>("all")
  const [point, setPoint] = useState<number | null>(null)
  const data = performance.status === "ready" ? performance.data : null
  const days = TREND_RANGES.find((r) => r.value === range)!.days
  const today = now.toDateString()
  // The page re-renders every few seconds; the line is given new points only when the series, the range or the day changes.
  const rows = useMemo(() => (data ? trendRows(data.series, days, now) : []), [data, days, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const values = useMemo(() => rows.map((row) => row.value), [rows])
  const made = data ? Number(data.realized_usd) : null
  const first = data?.series[0]
  const few = data !== null && fewDays(data.series)
  const scrubbed = point === null ? undefined : rows[point]

  return (
    <section aria-label="What their calls made">
      <div className={page.money}>
        <div>
          <div className={page.figure} aria-live="polite">
            {made === null ? <span className={page.muted}>{performance.status === "error" ? "No figure yet" : " "}</span> : <span className={page.moved} data-direction={direction(scrubbed?.value ?? made)}>{signedMoney(scrubbed?.value ?? made)}</span>}
          </div>
          <div className={page.changeLine}>{scrubbed ? day(scrubbed.day) : data && !first ? "Nothing sold yet" : ""}</div>
        </div>
        {few && <DayBars series={data.series} />}
        {first && !few && (
          <SegmentedControl
            className={desk.track}
            label="Chart range"
            options={TREND_RANGES.map((r) => ({ value: r.value, label: r.label }))}
            value={range}
            onValueChange={(value) => {
              setPoint(null)
              setRange(value as TrendRange)
            }}
          />
        )}
      </div>
      {performance.status === "loading" && <Skeleton label="Loading what sales made" lines={3} className={page.chartSlot} />}
      {performance.status === "error" && (
        <div className={page.messages}>
          <RegionNote title="What their calls made did not load" message={performance.error} onRetry={performance.retry} />
        </div>
      )}
      {!few && values.length > 1 && <HistoryLine values={values} date={(i) => day(rows[i]!.day)} point={point} onPoint={setPoint} label="What sales made, by day" direction={direction(made ?? 0)} says={(i) => `${signedMoney(values[i]!)}, ${day(rows[i]!.day)}`} base={0} />}
      {data && first && !few && values.length < 2 && <p className={page.facts}>No sales in this range.</p>}
    </section>
  )
}
