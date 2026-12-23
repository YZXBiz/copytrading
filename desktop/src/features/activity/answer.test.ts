import { describe, expect, it } from "vitest"
import type { AccountOverview, SourceActivity, SourceInstruction, TradingConfiguration } from "../../../shared/contract"
import { draftFromCall } from "@/features/account/manual-draft"
import { answerDraft, answerLabel, answerParts, buyAmount, chosenPart, sharesToSell } from "./answer"

const draft = (over: Partial<SourceInstruction>) => draftFromCall({ action: "reduce", symbol: "CIFR", price: null, ...over } as SourceInstruction)
const post = { guru_id: "zhao", source_at: "2026-12-23T18:00:00Z" } as SourceActivity
const buy = (remaining_qty: string, over: object = {}) => ({ remaining_qty, posted_at: "2026-12-23T15:00:00Z", guru_price: "8.1", ...over })
const account = (buys: object[], id = "a", symbol = "CIFR") => ({ account_id: id, total_exposure_usd: "0", positions: [{ symbol, lots: [{ guru_id: "zhao", buys }] }] }) as unknown as AccountOverview
const config = {
  accounts: [{ id: "a", policy: { max_order_usd: "500", max_symbol_usd: "1000", max_total_usd: "3000" } }],
  routes: [
    { guru_id: "crypto", connections: [{ account_id: "a", full_position_usd: "100" }] },
    { guru_id: "zhao", connections: [{ account_id: "a", full_position_usd: "1520" }] },
  ],
} as unknown as TradingConfiguration
const label = (d: ReturnType<typeof draft>, accounts: AccountOverview[], now: number | null = null) => answerLabel(d, accounts, { post, config, now })

describe("the parts of a sell", () => {
  it("offers the usual four, and the guru's own when it is none of them", () => {
    expect(answerParts(draft({ fraction: "0.10" })).map((p) => p.label)).toEqual(["10%", "25%", "Half", "All"])
    expect(answerParts(draft({ fraction: "0.3" })).map((p) => p.value)).toEqual(["0.3", "0.1", "0.25", "0.5", "1"])
    expect(answerParts(draft({ action: "buy" }))).toEqual([])
  })

  it("marks the part the post named, however it was written, and none when it named none", () => {
    const parts = answerParts(draft({ fraction: "0.10" }))
    expect(chosenPart(draft({ fraction: "0.10" }), parts)).toBe("0.1")
    expect(chosenPart(draft({}), parts)).toBe("")
  })
})

describe("sharesToSell", () => {
  const tenth = draft({ fraction: "0.1" })
  it("is the part of what this guru's earlier buys still hold", () => {
    expect(sharesToSell(tenth, account([buy("9"), buy("0.4")]), post)).toBeCloseTo(0.94)
    expect(sharesToSell(tenth, account([buy("9.4"), buy("5", { posted_at: "2026-12-23T18:30:00Z" })]), post)).toBeCloseTo(0.94)
    expect(sharesToSell(tenth, account([buy("9.4")]), { ...post, guru_id: "crypto" })).toBeNull()
    expect(sharesToSell(tenth, account([]), post)).toBeNull()
    expect(sharesToSell(tenth, undefined, post)).toBeNull()
  })

  it("counts only the buys at the price the sell names", () => {
    const held = account([buy("5"), buy("3", { guru_price: "9.20" })])
    expect(sharesToSell(draft({ action: "close", entry_price: "9.2" }), held, post)).toBe(3)
    expect(sharesToSell(draft({ action: "close", entry_price: "7" }), held, post)).toBeNull()
  })

  it("does not guess a share of what was first bought", () => {
    // 10 bought, 5 left: half of the original is all five, not two and a half, and only the engine knows the ten.
    expect(sharesToSell(draft({ fraction: "0.5", exit_basis: "original_position" }), account([buy("5")]), post)).toBeNull()
    expect(sharesToSell(draft({ action: "close", exit_basis: "original_position" }), account([buy("5")]), post)).toBe(5)
  })
})

describe("answerLabel", () => {
  const sell = draft({ fraction: "0.1" })
  const held = account([buy("9.4")])
  it("asks how much before it offers a sale the post gave no size for", () => {
    expect(label(draft({}), [held], 41.32)).toBe("Pick how much")
  })

  it("says the shares and what they come to, or the price the post named", () => {
    expect(label(sell, [held], 41.32)).toBe("Sell 0.94 shares, about $38.84")
    expect(label(sell, [held])).toBe("Sell 0.94 shares")
    expect(label(draft({ fraction: "0.1", price: "7.95" }), [held], 41.32)).toBe("Sell 0.94 shares at $7.95")
  })

  it("says which buy it sells, and when it counts from what was first bought", () => {
    expect(label(draft({ action: "close", entry_price: "8.1", price: "9" }), [held])).toBe("Sell 9.4 of the $8.10 shares at $9.00")
    expect(label(draft({ action: "close", entry_price: "7", price: "9" }), [held])).toBe("Sell all of the $7.00 CIFR buy at $9.00")
    expect(label(draft({ fraction: "0.5", exit_basis: "original_position" }), [held])).toBe("Sell half of the original CIFR buy")
  })

  it("adds up the accounts, and falls back to the part when one holding is not known", () => {
    expect(label(sell, [held, account([buy("0.6")], "b")])).toBe("Sell 1 share in 2 accounts")
    expect(label(sell, [held, account([], "b")], 41.32)).toBe("Sell 10% of CIFR in 2 accounts")
    expect(label(sell, [], 41.32)).toBe("Sell 10% of CIFR")
  })

  it("never says zero shares of a coin or of a sliver", () => {
    expect(label(draft({ symbol: "BTC/USD", fraction: "0.1" }), [account([buy("0.0004")], "a", "BTC/USD")], 64_000)).toBe("Sell 10% of BTC/USD, about $2.56")
    expect(label(sell, [account([buy("0.0001")])])).toBe("Sell 10% of CIFR")
  })

  it("says what a buy spends", () => {
    expect(label(draft({ action: "buy", symbol: "SOXL", price: "45.8", fraction: "0.1666666666666666666666666667" }), [held])).toBe("Buy $253.33 of SOXL at $45.80")
    expect(label(draft({ action: "buy", symbol: "SOXL", price: "45.8" }), [])).toBe("Buy SOXL at $45.80")
  })
})

describe("buyAmount", () => {
  const spends = (over: Partial<SourceInstruction>, a = account([])) => buyAmount(draft({ action: "buy", symbol: "SOXL", price: "45.8", ...over }), a, post, config)
  it("is the largest single buy when the call gives no size, or asks for more", () => {
    expect(spends({})).toEqual({ usd: 500, about: false })
    expect(spends({ fraction: "0.5" })).toEqual({ usd: 500, about: false })
    expect(spends({ usd_amount: "200" })).toEqual({ usd: 200, about: false })
  })

  it("counts a sixth of this guru's own full position, not another's in the same account", () => {
    expect(spends({ fraction: "0.1666666666666666666666666667" })).toEqual({ usd: 253.33, about: false })
    expect(buyAmount(draft({ action: "buy", symbol: "SOL/USD", price: "142", fraction: "0.5" }), account([]), { ...post, guru_id: "crypto" }, config)).toEqual({ usd: 50, about: false })
  })

  it("is cut to the room the account's limits leave, and says nothing when there is none", () => {
    const holding = (invested: string, qty = "0") => ({ ...account([]), total_exposure_usd: invested, positions: [{ symbol: "SOXL", owned_qty: qty, avg_entry_price: "40", current_price: "45", lots: [] }] }) as unknown as AccountOverview
    expect(spends({}, holding("2880.5"))).toEqual({ usd: 119.5, about: true })
    expect(spends({}, holding("900", "20"))).toEqual({ usd: 100, about: true })
    expect(spends({}, holding("3000"))).toBeNull()
  })
})

describe("answerDraft", () => {
  const call = (...calls: object[]) => ({ calls, accountIds: ["a"], source: { destinations: [{ account_id: "a", instruction_outcomes: [] }] } }) as never
  it("is for one trade; several or none go to the full sheet", () => {
    expect(answerDraft(call({ action: "buy", symbol: "F", price: null }))?.symbol).toBe("F")
    expect(answerDraft(call())).toBeNull()
    expect(answerDraft(call({ action: "buy", symbol: "F", price: null }, { action: "buy", symbol: "X", price: null }))).toBeNull()
  })

  it("asks how much again when the buy the sell names is not here", () => {
    const sell = { action: "close", symbol: "NVDA", price: "188.5", entry_price: "150" }
    const held = (outcome: string) => ({ calls: [sell], accountIds: ["a"], source: { destinations: [{ account_id: "a", instruction_outcomes: [outcome] }] } }) as never
    expect(answerDraft(held("named_buy_not_held"))).toMatchObject({ symbol: "NVDA", price: "188.5", entryPrice: "", fraction: "" })
    expect(answerDraft(held("approval_required"))).toMatchObject({ entryPrice: "150", fraction: "1" })
  })
})
