import { describe, expect, it } from "vitest"
import type { SourceActivity, TradingConfiguration } from "../../../shared/contract"
import { amountOf, callPrice, callRow, followedPosts, groupCalls } from "./call-rows"

const NOW = new Date("2026-11-03T19:00:00Z")
const post = (over: Partial<SourceActivity>): SourceActivity => ({
  sequence: 1,
  source_at: "2026-11-03T15:00:00Z",
  text: "x",
  decision: "trade",
  guru_id: "g",
  instructions: [{ action: "buy", symbol: "SOXS", price: "40.45" }],
  destinations: [],
  ...over,
})
const order = (over: object = {}) => ({ client_id: "c", symbol: "SOXS", side: "buy", status: "filled", quantity: "1", filled_quantity: "1", average_fill_price: "40", budget_usd: "40", instruction_index: 0, ...over })
const dest = (over: object = {}) => ({ account_id: "a", environment: "paper", status: "done", instruction_outcomes: ["order_linked"], orders: [order()], ...over }) as never
const row = (over: Partial<SourceActivity>, skipped = false) => callRow(post(over), NOW, skipped)
const held = [dest({ status: "review_required", instruction_outcomes: [], orders: [] })]

describe("callRow", () => {
  it("says what became of each kind of post", () => {
    expect(row({ decision: "ignore" })).toMatchObject({ state: "talk", title: "Market talk", call: null })
    expect(row({ destinations: held })).toMatchObject({ state: "waiting", title: "Buy SOXS" })
    expect(row({ destinations: held }, true)).toMatchObject({ state: "skipped", title: "Skipped SOXS", call: null })
    expect(row({ destinations: [dest()] })).toMatchObject({ state: "copied", title: "Bought SOXS" })
    expect(row({ destinations: [dest({ orders: [order({ side: "sell" })] })] })).toMatchObject({ state: "copied", title: "Sold SOXS" })
    expect(row({ destinations: [dest({ orders: [order({ status: "canceled", filled_quantity: "0" })] })] })).toMatchObject({ state: "missed", title: "Missed SOXS" })
    expect(row({ destinations: [dest({ instruction_outcomes: ["price_not_given"], orders: [] })] })).toMatchObject({ state: "missed", title: "Missed SOXS" })
    expect(row({ decision: null, instructions: [] })).toMatchObject({ state: "reading", title: "Reading it" })
  })

  it("is a missed call, not a waiting one, once its trading day is over", () => {
    expect(callRow(post({ destinations: held }), new Date("2026-11-05T19:00:00Z"), false)).toMatchObject({ state: "missed", call: null })
  })

  it("says a trade still being worked on is on its way, never that it was missed", () => {
    expect(row({ delivery_status: "pending" } as never)).toMatchObject({ state: "reading", title: "Buy SOXS" })
  })

  it("counts other stocks the same post bought", () => {
    expect(row({ destinations: [dest({ orders: [order(), order({ client_id: "d", symbol: "F" })] })] }).title).toBe("Bought SOXS +1")
  })
})

describe("amountOf", () => {
  const both = row({ destinations: [dest(), dest({ account_id: "real", environment: "live", orders: [order({ filled_quantity: "2" })] })] })
  it("never adds real and paper money together", () => {
    expect(amountOf(both, null)).toBe(80)
    expect(amountOf(both, "a")).toBe(40)
    expect(amountOf(both, "real")).toBe(80)
  })
  it("adds accounts of one kind, and leaves out the owner's own later sale", () => {
    expect(amountOf(row({ destinations: [dest(), dest({ account_id: "b" })] }), null)).toBe(80)
    expect(amountOf(row({ destinations: [dest({ orders: [order({ client_id: "lotsale-1", side: "sell" })] })] }), null)).toBeNull()
  })
})

describe("groupCalls", () => {
  it("puts what waits first, whatever its day, then the days in order", () => {
    const rows = [row({ sequence: 4, decision: "ignore" }), row({ sequence: 3, destinations: held }), row({ sequence: 2, destinations: [dest()] }), row({ sequence: 1, source_at: "2026-11-02T15:00:00Z", destinations: [dest()] })]
    expect(groupCalls(rows, NOW, "America/New_York").map((g) => [g.key, g.rows.map((r) => r.id)])).toEqual([["waiting", [3]], ["2026-11-03", [4, 2]], ["2026-11-02", [1]]])
  })
})

describe("followedPosts", () => {
  const config = { routes: [{ source: "discord", channel_id: "1" }] } as unknown as TradingConfiguration
  const posts = [post({ sequence: 1, source_id: "discord:1:9" }), post({ sequence: 2, source_id: "discord:2:9" }), post({ sequence: 3 })]
  it("keeps the posts of the channels the setup copies, and every post before there is a setup", () => {
    expect(followedPosts(posts, config).map((p) => p.sequence)).toEqual([1])
    expect(followedPosts(posts, null)).toBe(posts)
  })
})

describe("callPrice", () => {
  it("is the call's price, else its stop's, else none", () => {
    expect(callPrice(post({}))).toEqual({ price: 40.45, stop: false })
    expect(callPrice(post({ instructions: [], stops: [{ symbol: "SOXL", stop_price: "44.5" }] as never }))).toEqual({ price: 44.5, stop: true })
    expect(callPrice(post({ instructions: [] }))).toBeNull()
  })
})
