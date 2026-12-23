import { describe, expect, it } from "vitest"
import type { AccountFeedItem } from "../../../../shared/contract"
import { chartPins, tradesOf } from "./pins"
import { balanceRows } from "./range-view"

const day = (n: number) => `2026-12-${String(n).padStart(2, "0")}T21:00:00Z`
const rows = balanceRows([1, 2, 3, 4, 5].map((n) => ({ at: day(n), equity: 100 * n })))
const item = (sequence: number, at: string, change: Partial<AccountFeedItem> = {}): AccountFeedItem => ({
  sequence, at, kind: "bought", source: "guru", side: "buy", symbol: "SOXL", shares: "1", price: "10", amount: "10", guru_id: "赵哥",
  message_id: null, order_id: null, lot_id: null, changes: [], reason: null, ...change,
})

describe("tradesOf", () => {
  it("keeps what was bought or sold and nothing else", () => {
    const items = [item(1, day(1)), item(2, day(2), { kind: "sold" }), item(3, day(3), { kind: "cancelled", amount: null }), item(4, day(4), { kind: "limits_changed", symbol: null })]
    expect(tradesOf(items).map((t) => [t.sequence, t.sold])).toEqual([[1, false], [2, true]])
  })
})

describe("chartPins", () => {
  it("puts a trade on the line between the two points it happened between", () => {
    const [pin] = chartPins(tradesOf([item(1, "2026-12-02T09:00:00Z")]), rows, 0.05)
    expect(pin).toMatchObject({ x: 0.125, balance: 150 })
  })
  it("leaves out trades from before the range and puts one newer than the last point at the end", () => {
    const pins = chartPins(tradesOf([item(1, "2026-11-30T09:00:00Z"), item(2, "2026-12-06T09:00:00Z")]), rows, 0.05)
    expect(pins).toEqual([expect.objectContaining({ x: 1, balance: 500 })])
  })
  it("shares a pin between trades too close to tell apart, newest first, and never grows it past the gap", () => {
    const at = (hour: number) => `2026-12-03T${String(hour).padStart(2, "0")}:00:00Z`
    const pins = chartPins(tradesOf([item(1, at(1)), item(2, at(3)), item(3, at(5)), item(4, at(20))]), rows, 0.05)
    expect(pins.map((p) => p.trades.map((t) => t.sequence))).toEqual([[3, 2, 1], [4]])
  })
  it("has nothing to draw on fewer than two points", () => expect(chartPins(tradesOf([item(1, day(2))]), rows.slice(0, 1), 0.05)).toEqual([]))
})
