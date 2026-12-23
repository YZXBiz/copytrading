import { describe, expect, it } from "vitest"
import type { SourceActivity } from "../../../shared/contract"
import { callIndex, dailyPoints, rangeFor, sessionPoints } from "./price-around"

const post = { source_at: "2026-11-03T15:07:00Z" } as SourceActivity
const bar = (at: string, close = "10") => ({ at, close }) as never

describe("the price around a call", () => {
  it("uses the session only when it is the call's own day", () => {
    const today = [bar("2026-11-03T14:30:00Z"), bar("2026-11-03T14:35:00Z")]
    expect(sessionPoints(today, post)).toHaveLength(2)
    expect(sessionPoints([bar("2026-11-04T14:30:00Z"), bar("2026-11-04T14:35:00Z")], post)).toBeNull()
    expect(sessionPoints(today.slice(1), post)).toBeNull()
  })

  it("draws two weeks before the call, and drops a price that is not a number", () => {
    const days = [bar("2026-10-01T04:00:00Z"), bar("2026-10-30T04:00:00Z"), bar("2026-11-02T05:00:00Z", "x"), bar("2026-11-03T05:00:00Z")]
    expect(dailyPoints(days, post)).toHaveLength(2)
  })

  it("puts the call on the last point that had started", () => {
    const line = ["15:00", "15:05", "15:10"].map((t) => ({ at: Date.parse(`2026-11-03T${t}:00Z`), value: 1 }))
    expect(callIndex(line, post)).toBe(1)
    expect(callIndex(line.slice(2), post)).toBe(0)
  })

  it("asks for the shortest range that reaches back past the call", () => {
    const after = (days: number) => rangeFor(post, new Date(Date.parse(post.source_at) + days * 86_400_000))
    expect([1, 60, 200].map(after)).toEqual(["month", "six_months", "year"])
  })
})
