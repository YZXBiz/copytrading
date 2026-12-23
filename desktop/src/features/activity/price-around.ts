import type { Bar, DailyBar, DailyRange, SourceActivity } from "../../../shared/contract"
import { tradingDay } from "./deadline"

// The price around a call: its own day in five-minute steps while that is the day the broker has, else day by day from before it.

export interface PricePoint {
  at: number
  value: number
}

const DAY = 86_400_000
/** How much of the time before the call is drawn, so the line shows what it was called into. */
const BEFORE = 14 * DAY

const points = (bars: Pick<Bar, "at" | "close">[]) => bars.map((b) => ({ at: Date.parse(b.at), value: Number(b.close) })).filter((p) => Number.isFinite(p.value))

/** The session's points when it is the call's own day, else null. */
export function sessionPoints(bars: Bar[], post: SourceActivity): PricePoint[] | null {
  const line = points(bars)
  return line.length > 1 && tradingDay(new Date(line[0]!.at)) === tradingDay(new Date(post.source_at)) ? line : null
}

export const dailyPoints = (bars: DailyBar[], post: SourceActivity): PricePoint[] => points(bars).filter((p) => p.at >= Date.parse(post.source_at) - BEFORE)

/** The shortest range that reaches back past the call. */
export const rangeFor = (post: SourceActivity, now: Date): DailyRange => {
  const age = now.getTime() - Date.parse(post.source_at)
  return age < 25 * DAY ? "month" : age < 170 * DAY ? "six_months" : "year"
}

/** Which point the call sits on: the last one that had started when it was posted. */
export function callIndex(line: PricePoint[], post: SourceActivity): number {
  const at = Date.parse(post.source_at)
  return Math.max(0, line.findLastIndex((p) => p.at <= at))
}
