import { describe, expect, it } from "vitest"
import type { SourceActivity } from "../../../shared/contract"
import { bucketOf, dayKey, daySummary, shiftDay, skipReasonsOf } from "./post-bucket"

const NOW = new Date("2026-11-04T19:00:00Z")
const ZONE = "America/New_York"
const post = (over: Partial<SourceActivity>): SourceActivity => ({ sequence: 1, source_at: "2026-11-04T15:00:00Z", text: "x", decision: "trade", guru_id: "g", instructions: [], destinations: [], ...over })
const order = (status: string) => ({ client_id: "c", symbol: "F", side: "buy", status, quantity: "1", filled_quantity: status === "filled" ? "1" : "0", average_fill_price: "10", budget_usd: "10" })
const dest = (over: object) => ({ account_id: "a", status: "done", instruction_outcomes: [] as string[], ...over }) as never

const chat = post({ sequence: 1, decision: "ignore" })
const filled = post({ sequence: 2, destinations: [dest({ instruction_outcomes: ["order_linked"], orders: [order("filled")] })] })
const held = post({ sequence: 3, destinations: [dest({ status: "review_required" })] })
const refused = post({ sequence: 4, destinations: [dest({ instruction_outcomes: ["price_not_given"] })] })
const cancelled = post({ sequence: 5, destinations: [dest({ instruction_outcomes: ["order_linked"], orders: [order("canceled")] })] })
const unread = post({ sequence: 6, decision: null })

describe("bucketOf", () => {
  it("sorts each post into its one word", () => {
    expect([chat, filled, held, refused, cancelled, unread].map((p) => bucketOf(p, NOW))).toEqual(["ignored", "traded", "waiting", "skipped", "skipped", null])
  })

  it("lets a held call expire into skipped once its trading day is over", () => {
    expect(bucketOf(held, new Date("2026-11-06T19:00:00Z"))).toBe("skipped")
  })

  it("counts a call the owner skipped as skipped, not waiting, in every count", () => {
    expect(bucketOf(held, NOW, true)).toBe("skipped")
    const other = { ...held, sequence: 15 }
    const skipped = (p: SourceActivity) => p.sequence === held.sequence
    expect(daySummary([held, other], "2026-11-04", ZONE, NOW, skipped).waiting?.text).toBe("1 call is waiting for you")
    expect(daySummary([held], "2026-11-04", ZONE, NOW, skipped).waiting).toBeNull()
  })
})

describe("days", () => {
  it("reads the day in the zone given", () => {
    expect(dayKey(new Date("2026-11-05T02:00:00Z"), ZONE)).toBe("2026-11-04")
    expect(dayKey(new Date("2026-11-05T02:00:00Z"), "UTC")).toBe("2026-11-05")
    expect(shiftDay("2026-11-01", -1)).toBe("2026-10-31")
  })
})

describe("daySummary", () => {
  const fill = (over: object) => ({ ...order("filled"), ...over })
  const bought = post({ sequence: 10, destinations: [dest({ orders: [fill({ filled_quantity: "2", average_fill_price: "49.97" })] })] })
  const partlySold = post({ sequence: 11, destinations: [dest({ orders: [fill({ side: "sell", status: "partially_filled", quantity: "10", filled_quantity: "4", average_fill_price: "13.30" })] })] })
  const ownSale = post({ sequence: 12, destinations: [dest({ orders: [fill({ client_id: "lotsale-1", side: "sell" })] })] })
  const otherDay = post({ sequence: 13, source_at: "2026-11-03T15:00:00Z", destinations: [dest({ orders: [fill({})] })] })
  const paperOnly = (p: SourceActivity): SourceActivity => ({ ...p, destinations: p.destinations.map((d) => ({ ...d, environment: "paper" })) })
  // A setup of paper accounts only, unless a test says otherwise: the day reads with no label.
  const day = (posts: SourceActivity[], now = NOW) => daySummary(posts.map(paperOnly), "2026-11-04", ZONE, now, undefined, ["paper"])

  it("says the day's buys and sells by what filled, and the calls that wait", () => {
    expect(day([bought, partlySold, ownSale, otherDay, cancelled, held])).toEqual({
      trades: "Bought $99.94 in 1 order, sold $53.20 in 1 order.",
      waiting: { text: "1 call is waiting for you", accountId: "a" },
    })
  })

  it("counts orders and calls in the plural, and one side alone", () => {
    const more = day([bought, { ...bought, sequence: 14 }, held, { ...held, sequence: 15 }])
    expect(more.trades).toBe("Bought $199.88 in 2 orders.")
    expect(more.waiting?.text).toBe("2 calls are waiting for you")
    expect(day([partlySold]).trades).toBe("Sold $53.20 in 1 order.")
  })

  it("keeps real money apart from paper, real money first, when the day has fills in both", () => {
    const paper = paperOnly
    const real = post({ sequence: 16, destinations: [dest({ account_id: "real", environment: "live", orders: [fill({ filled_quantity: "5", average_fill_price: "50" })] })] })
    const mixed = (posts: SourceActivity[]) => daySummary(posts, "2026-11-04", ZONE, NOW, undefined, ["paper", "live"])
    expect(mixed([paper(bought), paper(partlySold), real]).trades).toBe("Real money: bought $250.00 in 1 order. Paper: bought $99.94 in 1 order, sold $53.20 in 1 order.")
    // One post copied into both accounts is still two kinds of money.
    const both = post({ sequence: 17, destinations: [...paper(bought).destinations, ...real.destinations, ...real.destinations] })
    expect(mixed([both]).trades).toBe("Real money: bought $500.00 in 2 orders. Paper: bought $99.94 in 1 order.")
  })

  it("drops the label only when every account of the setup is the one kind that filled", () => {
    const real = post({ sequence: 16, destinations: [dest({ environment: "live", orders: [fill({ filled_quantity: "5", average_fill_price: "50" })] })] })
    const at = (posts: SourceActivity[], setup: ("live" | "paper")[] | null) => daySummary(posts, "2026-11-04", ZONE, NOW, undefined, setup).trades
    expect(at([real], ["live"])).toBe("Bought $250.00 in 1 order.")
    expect(at([paperOnly(bought)], ["paper", "paper"])).toBe("Bought $99.94 in 1 order.")
    // A setup with a live account: paper money says it is paper, and real money says it is real.
    expect(at([paperOnly(bought)], ["paper", "live"])).toBe("Paper: bought $99.94 in 1 order.")
    expect(at([real], ["paper", "live"])).toBe("Real money: bought $250.00 in 1 order.")
    // Before the accounts are read, nothing is assumed.
    expect(at([paperOnly(bought)], null)).toBe("Paper: bought $99.94 in 1 order.")
    // A fill whose account is not on record as live or paper is never counted as paper, nor left unlabelled.
    expect(at([real, bought], ["live"])).toBe("Real money: bought $250.00 in 1 order. Account type unknown: bought $99.94 in 1 order.")
    expect(at([bought], ["paper"])).toBe("Account type unknown: bought $99.94 in 1 order.")
  })

  it("says nothing traded, and stops counting a call once its trading day is over", () => {
    expect(day([chat, refused, cancelled, held], new Date("2026-11-06T19:00:00Z"))).toEqual({ trades: "Nothing was bought or sold.", waiting: null })
  })
})

describe("skipReasonsOf", () => {
  it("names why a post was skipped, or that it was not copied", () => {
    expect(skipReasonsOf(refused)).toEqual(["The post gave no price"])
    expect(skipReasonsOf(cancelled)).toEqual(["Not copied"])
  })
})
