import { describe, expect, it } from "vitest"
import type { SourceActivity } from "../../../shared/contract"
import { bucketOf, dayKey, daySummary } from "./post-bucket"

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

  it("counts a call the owner skipped as skipped, not waiting", () => {
    expect(bucketOf(held, NOW, true)).toBe("skipped")
  })
})

describe("days", () => {
  it("reads the day in the zone given", () => {
    expect(dayKey(new Date("2026-11-05T02:00:00Z"), ZONE)).toBe("2026-11-04")
    expect(dayKey(new Date("2026-11-05T02:00:00Z"), "UTC")).toBe("2026-11-05")
  })
})

describe("daySummary", () => {
  const fill = (over: object) => ({ ...order("filled"), ...over })
  const bought = post({ sequence: 10, destinations: [dest({ orders: [fill({ filled_quantity: "2", average_fill_price: "49.97" })] })] })
  const partlySold = post({ sequence: 11, destinations: [dest({ orders: [fill({ side: "sell", status: "partially_filled", quantity: "10", filled_quantity: "4", average_fill_price: "13.30" })] })] })
  const ownSale = post({ sequence: 12, destinations: [dest({ orders: [fill({ client_id: "lotsale-1", side: "sell" })] })] })
  const real = post({ sequence: 16, destinations: [dest({ account_id: "real", environment: "live", orders: [fill({ filled_quantity: "5", average_fill_price: "50" })] })] })
  const paper = (p: SourceActivity): SourceActivity => ({ ...p, destinations: p.destinations.map((d) => ({ ...d, environment: "paper" })) })

  it("adds up what filled on each side, and leaves out the owner's own later sale", () => {
    expect(daySummary([bought, partlySold, ownSale, cancelled, held].map(paper), ["paper"])).toBe("Bought $99.94, sold $53.20")
    expect(daySummary([bought, { ...bought, sequence: 14 }].map(paper), ["paper"])).toBe("Bought $199.88")
    expect(daySummary([paper(partlySold)], ["paper"])).toBe("Sold $53.20")
  })

  it("keeps real money apart from paper, real money first, even in one post", () => {
    expect(daySummary([paper(bought), paper(partlySold), real], ["paper", "live"])).toBe("Real money: bought $250.00. Paper: bought $99.94, sold $53.20")
    const both = post({ sequence: 17, destinations: [...paper(bought).destinations, ...real.destinations] })
    expect(daySummary([both], ["paper", "live"])).toBe("Real money: bought $250.00. Paper: bought $99.94")
    expect(daySummary([both], ["paper", "live"], "real")).toBe("Real money: bought $250.00")
  })

  it("drops the label only when every account of the setup is the one kind that filled", () => {
    expect(daySummary([real], ["live"])).toBe("Bought $250.00")
    expect(daySummary([paper(bought)], ["paper", "live"])).toBe("Paper: bought $99.94")
    // Before the accounts are read, nothing is assumed.
    expect(daySummary([paper(bought)], [])).toBe("Paper: bought $99.94")
    // A fill whose account is not on record as live or paper is never counted as paper, nor left unlabelled.
    expect(daySummary([real, bought], ["live"])).toBe("Real money: bought $250.00. Account type unknown: bought $99.94")
    expect(daySummary([bought], ["paper"])).toBe("Account type unknown: bought $99.94")
  })

  it("says nothing when nothing traded", () => {
    expect(daySummary([chat, refused, cancelled, held], ["paper"])).toBeNull()
  })
})
