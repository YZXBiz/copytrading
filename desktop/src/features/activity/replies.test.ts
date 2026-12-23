import { describe, expect, it } from "vitest"
import type { SourceActivity } from "../../../shared/contract"
import { count, repliesTo } from "./replies"

const NOW = new Date("2026-11-03T19:00:00Z")
const order = (over: object = {}) => ({ client_id: "c", symbol: "SOXL", side: "buy", status: "filled", quantity: "5.53", filled_quantity: "5.53", average_fill_price: "45.79", budget_usd: "253.33", instruction_index: 0, created_at: "2026-11-03T15:00:02Z", ...over })
const dest = (over: object = {}) => ({ account_id: "a", environment: "paper", status: "done", instruction_outcomes: ["order_linked"], orders: [order()], ...over })
const post = (over: object): SourceActivity => ({ sequence: 1, source_at: "2026-11-03T15:00:00Z", text: "x", decision: "trade", guru_id: "g", instructions: [{ action: "buy", symbol: "SOXL", price: "45.8" }], destinations: [dest()], ...over }) as SourceActivity
const said = (p: SourceActivity) => repliesTo(p, NOW, false)

describe("repliesTo", () => {
  it("says what was bought and for how much, and when it was done", () => {
    const timeline = [{ step: "submitted", at: "2026-11-03T15:00:02Z", client_id: "c" }, { step: "filled", at: "2026-11-03T15:00:04Z", client_id: "c" }]
    expect(said(post({ destinations: [dest({ timeline })] }))).toMatchObject([{ account: "a", live: false, when: "4 seconds later", lines: [{ text: "Bought 5.53 SOXL at $45.79.", failed: false }] }])
  })

  it("names the part of a full position only when the post gave one", () => {
    const under = (fraction?: string) => said(post({ instructions: [{ action: "buy", symbol: "SOXL", price: "45.8", fraction }] }))[0]!.lines[0]!.under
    expect(under("0.1666666666666666666666666667")).toBe("$253.22, a sixth of a full position.")
    expect(under("1")).toBe("$253.22, a full position.")
    expect(under()).toBe("$253.22.")
  })

  it("answers once for each account", () => {
    const two = said(post({ destinations: [dest(), dest({ account_id: "real", environment: "live", instruction_outcomes: ["no_open_lot"], orders: [] })] }))
    expect(two.map((r) => [r.account, r.live])).toEqual([["a", false], ["real", true]])
  })

  it("has no answer yet from an account that waits for the owner", () => {
    expect(said(post({ destinations: [dest({ status: "review_required", instruction_outcomes: [], orders: [] })] }))).toEqual([])
  })
})

describe("count", () => {
  it("keeps enough digits to know the amount", () => {
    expect([5.531, 0.04121, 1204].map(count)).toEqual(["5.53", "0.0412", "1,204"])
  })
})
