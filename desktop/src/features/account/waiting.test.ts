import { describe, expect, it } from "vitest"
import type { SourceActivity, SourceInstruction } from "../../../shared/contract"
import { namedBuyNote } from "@/features/activity/outcome"
import { callTitle, copyLabel, meaningOf, openCall, suggestedCalls, waitingCall, whyWaits } from "./waiting"

const post = (over: Partial<SourceActivity> = {}): SourceActivity => ({
  sequence: 1,
  source_at: "2026-11-03T15:00:00Z",
  text: "sell soxs 45",
  decision: "review",
  guru_id: "g",
  instructions: [{ action: "close", symbol: "SOXS", price: "45", entry_price: "40" }],
  destinations: [],
  ...over,
})
const dest = (account_id: string, status: string, instruction_outcomes: string[] = []) => ({ account_id, status, instruction_outcomes })
const NOW = new Date("2026-11-03T19:00:00Z") // 2:00 PM in New York

describe("waitingCall", () => {
  it("waits on every account that holds the call, sorted", () => {
    const call = waitingCall(post({ destinations: [dest("b", "review_required"), dest("a", "review_required"), dest("c", "delivered", ["order_linked"])] }))
    expect(call?.accountIds).toEqual(["a", "b"])
    expect(call?.awaitsApproval).toBe(false)
    expect(call?.calls).toHaveLength(1)
  })

  it("is an approval only when every account waits because it asked to approve each order", () => {
    expect(waitingCall(post({ destinations: [dest("a", "delivered", ["approval_required"])] }))?.awaitsApproval).toBe(true)
    expect(waitingCall(post({ destinations: [dest("a", "delivered", ["approval_required"]), dest("b", "review_required")] }))?.awaitsApproval).toBe(false)
    expect(waitingCall(post({ destinations: [dest("a", "delivered", ["named_buy_not_held"])] }))?.awaitsApproval).toBe(false)
  })

  it("places only the parts an account held, or what the reader suggested", () => {
    const two = [
      { action: "buy" as const, symbol: "F", price: "10" },
      { action: "close" as const, symbol: "SOFI", price: "20" },
    ]
    expect(waitingCall(post({ instructions: two, destinations: [dest("a", "delivered", ["order_linked", "approval_required"])] }))?.calls).toEqual([two[1]])
    const suggested = [{ action: "buy" as const, symbol: "NIO", price: null }]
    expect(waitingCall(post({ suggested, destinations: [dest("a", "review_required")] }))?.calls).toEqual(suggested)
  })

  it("asks how much when the post says to sell but not how much", () => {
    // "SOFI 冲高到13.3附近可以考虑出", as the engine sent it on Dec 23: read, with nothing it can suggest.
    const sell = { action: "sell" as const, action_words: "可以考虑出", stock: { ticker: "SOFI", words: "SOFI" }, price: { kind: "exact" as const, value: "13.3", words: "13.3" }, share: { kind: "not_given" as const }, sell_from: { kind: "not_said" as const } }
    const reads = (...calls: (typeof sell | (Omit<typeof sell, "share"> & { share: { kind: "all"; words: string } }))[]) =>
      post({ instructions: [], suggested: [], reading: { kind: "suggestion", summary: "", calls }, destinations: [dest("a", "review_required")] })
    const calls = waitingCall(reads(sell))!.calls
    expect(calls).toEqual([{ action: "reduce", symbol: "SOFI", price: "13.3", entry_price: null, fraction: null }])
    expect(callTitle(calls[0]!)).toBe("Sell some of SOFI")
    // Beside a call the engine could not suggest for another reason, nothing is offered alone: the owner enters both.
    expect(suggestedCalls(reads(sell, { ...sell, share: { kind: "all", words: "全部" } }))).toEqual([])
  })

  it("does not wait when nothing is held", () => {
    expect(waitingCall(post({ destinations: [dest("a", "delivered", ["order_linked"])] }))).toBeNull()
    expect(waitingCall(post())).toBeNull()
  })
})

describe("openCall", () => {
  const waiting = post({ destinations: [dest("a", "review_required")] })

  it("is open on its trading day", () => {
    expect(openCall(waiting, { skipped: false, now: NOW })).not.toBeNull()
  })

  it("closes when the owner skips it", () => {
    expect(openCall(waiting, { skipped: true, now: NOW })).toBeNull()
  })

  it("closes once the trading day ends at 20:00 New York", () => {
    expect(openCall(waiting, { skipped: false, now: new Date("2026-11-04T00:59:00Z") })).not.toBeNull() // 7:59 PM
    expect(openCall(waiting, { skipped: false, now: new Date("2026-11-04T01:00:00Z") })).toBeNull() // 8:00 PM
  })

  it("closes once the owner placed the trade by hand", () => {
    const order = { client_id: "manual-1" } as never
    const entered = post({ destinations: [{ ...dest("a", "review_required"), orders: [order] }] })
    expect(openCall(entered, { skipped: false, now: NOW })).toBeNull()
  })
})

describe("how a call reads", () => {
  const asks = (...calls: SourceInstruction[]) => meaningOf({ ...waitingCall(post({ destinations: [dest("a", "review_required")] }))!, calls })
  it("says the trade and its price, and how many more follow", () => {
    expect(asks({ action: "buy", symbol: "SOXS", price: "40.45" })).toBe("Buy SOXS at $40.45")
    expect(asks({ action: "close", symbol: "AEHR", price: "61.5" })).toBe("Sell all AEHR at $61.50")
    expect(asks({ action: "reduce", symbol: "WMT", price: null, fraction: "0.5" })).toBe("Sell half of WMT")
    expect(asks({ action: "reduce", symbol: "CIFR", price: null, fraction: "0.1" }, { action: "buy", symbol: "F", price: null })).toBe("Sell 10% of CIFR and 1 more")
    expect(asks()).toBe("Enter the trade yourself")
  })

  it("never invents a size the post did not give", () => {
    expect(callTitle({ action: "reduce", symbol: "SOXL", price: null })).toBe("Sell some of SOXL")
  })
})

describe("why a call waits (the words the pane uses)", () => {
  const why = (p: SourceActivity) => whyWaits(waitingCall(p)!, "a")

  it("names a suggestion, a condition and an approval", () => {
    expect(why(post({ parser_reason: "suggestion", destinations: [dest("a", "review_required")] }))).toEqual({ headline: "Waiting for you: a suggestion, not a trade", note: undefined })
    expect(why(post({ parser_reason: "conditional", destinations: [dest("a", "review_required")] }))?.headline).toBe("Waiting for you: the trade has a condition")
    expect(why(post({ decision: "trade", destinations: [dest("a", "delivered", ["approval_required"])] }))?.headline).toBe("Waiting for your approval")
  })

  it("explains a named buy that never filled or never reached the account", () => {
    const sell = (named: object) => post({ decision: "trade", destinations: [{ ...dest("a", "delivered", ["named_buy_not_held"]), named_buys: [named] } as never] })
    const filled = why(sell({ part: 0, posted_at: "2026-10-23T15:00:00Z", outcome: "not_filled" }))
    expect(filled).toEqual({ headline: "Waiting for you: no buy at the guru's price", note: "The $40.00 buy on Oct 23 never filled." })
    expect(why(sell({ part: 0, posted_at: null, outcome: null }))?.note).toBe("The guru's $40.00 buy never reached this account.")
  })

  it("has no reason for an account the call does not wait on", () => {
    expect(whyWaits(waitingCall(post({ destinations: [dest("a", "review_required")] }))!, "b")).toBeNull()
  })
})

describe("how a waiting call is shown", () => {
  const held = (instruction_outcomes: string[], over: Partial<SourceActivity> = {}) => waitingCall(post({ decision: "trade", destinations: [dest("a", "delivered", instruction_outcomes)], ...over }))!

  it("says what it asks for, and how many more follow", () => {
    expect(meaningOf(held(["approval_required"]))).toBe("Sell all SOXS at $45.00")
    const two = [{ action: "buy" as const, symbol: "F", price: "10" }, { action: "buy" as const, symbol: "SOFI", price: "20" }]
    expect(meaningOf(waitingCall(post({ suggested: two, destinations: [dest("a", "review_required")] }))!)).toBe("Buy F at $10.00 and 1 more")
    expect(meaningOf(waitingCall(post({ instructions: [], destinations: [dest("a", "review_required")] }))!)).toBe("Enter the trade yourself")
  })

  it("words the button for an approval, a copy and a trade to enter", () => {
    expect(copyLabel(held(["approval_required"]))).toBe("Approve")
    expect(copyLabel(waitingCall(post({ destinations: [dest("a", "review_required")] }))!)).toBe("Copy")
    expect(copyLabel(waitingCall(post({ instructions: [], destinations: [dest("a", "review_required")] }))!)).toBe("Enter trade")
  })
})

describe("namedBuyNote (shown on the ticket)", () => {
  const sell = (named: object) =>
    post({ instructions: [{ action: "close", symbol: "SOXS", price: "45", entry_price: "83.35" }], destinations: [{ ...dest("a", "delivered", ["named_buy_not_held"]), named_buys: [named] } as never] })

  it("says why the named buy was not made", () => {
    expect(namedBuyNote(sell({ part: 0, posted_at: "2026-10-23T15:00:00Z", outcome: "daily_entry_cap" }))).toBe(
      "The $83.35 buy on Oct 23 wasn't made. Your daily entry limit was reached.",
    )
  })

  it("says a sold or unfilled buy, and one that never arrived", () => {
    expect(namedBuyNote(sell({ part: 0, posted_at: "2026-10-23T15:00:00Z", outcome: "sold" }))).toBe("The $83.35 buy on Oct 23 is already sold.")
    expect(namedBuyNote(sell({ part: 0, posted_at: "2026-10-23T15:00:00Z", outcome: "not_filled" }))).toBe("The $83.35 buy on Oct 23 never filled.")
    expect(namedBuyNote(sell({ part: 0, posted_at: null, outcome: null }))).toBe("The guru's $83.35 buy never reached this account.")
  })

  it("is empty for a post with no held sell", () => {
    expect(namedBuyNote(post())).toBeNull()
  })
})
