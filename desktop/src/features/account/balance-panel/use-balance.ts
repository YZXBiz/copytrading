import { useMemo, useRef, useState } from "react"
import type { AccountOverview, HistoryRange } from "../../../../shared/contract"
import { dateTime, monthDay, percent, signedMoney, timeOfDay } from "@/lib/format"
import { useResult } from "@/lib/use-result"
import { dayChange } from "../model"
import { DEFAULT_RANGE, RANGES } from "./data"
import { formatWeekday } from "./format"
import { type BalanceRow, balanceRows, rangeStats, withLive } from "./range-view"

/** The balance, its history over the chosen range, and what it moved, up to now or up to the point under the finger. `version` changes when the page was told to read again. */
export function useBalance(account: AccountOverview, version: number) {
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

  return {
    selected,
    choose: (value: string) => {
      picked.current = true
      setPoint(null)
      setSelected(value as HistoryRange)
    },
    point,
    setPoint,
    picked,
    history,
    shown,
    rows,
    values,
    range,
    /** The first read of this range, with nothing to draw yet. */
    loading: pending && !switching,
    pending,
    showChart,
    tick,
    figure,
    direction: direction(moved) as "up" | "down" | "flat",
    /** "−$368.18 (12.00%)"; null when it is not known. */
    moved: move && `${signedMoney(moved)} (${percent(Math.abs(move.ratio), 2)})`,
    /** Over how long: "past month", "today", or "by Tuesday, Oct 20" under the finger. */
    over: scrubbed ? `by ${formatWeekday(scrubbed.time)}` : move && balance ? (ranged ? range.name : "today") : "",
    asOf: !scrubbed && move && balance ? (new Date(balance.observed_at).toDateString() === new Date().toDateString() ? timeOfDay(balance.observed_at) : dateTime(balance.observed_at)) : null,
  }
}
