import { describe, expect, it } from "vitest"
import type { AccountOverview, SourceInstruction } from "../../../shared/contract"
import { draftFromCall } from "@/features/account/manual-draft"
import { answerDraft, answerLabel, answerParts, chosenPart, sharesToSell } from "./answer"

const draft = (over: Partial<SourceInstruction>) => draftFromCall({ action: "reduce", symbol: "CIFR", price: null, ...over } as SourceInstruction)
const account = (owned: string, id = "a") => ({ account_id: id, positions: [{ symbol: "CIFR", owned_qty: owned }] }) as unknown as AccountOverview

describe("the parts of a sell", () => {
  it("offers the usual four, and the guru's own when it is none of them", () => {
    expect(answerParts(draft({ fraction: "0.10" })).map((p) => p.label)).toEqual(["10%", "25%", "Half", "All"])
    expect(answerParts(draft({ fraction: "0.3" })).map((p) => p.value)).toEqual(["0.3", "0.1", "0.25", "0.5", "1"])
    expect(answerParts(draft({ action: "buy" }))).toEqual([])
  })

  it("marks the part the post named, however it was written, and none when it named none", () => {
    expect(chosenPart(draft({ fraction: "0.10" }))).toBe("0.1")
    expect(chosenPart(draft({}))).toBe("")
  })
})

describe("sharesToSell", () => {
  it("is the part of what the account holds", () => {
    expect(sharesToSell(draft({ fraction: "0.1" }), account("9.4"))).toBeCloseTo(0.94)
    expect(sharesToSell(draft({ fraction: "0.1" }), account("0"))).toBeNull()
    expect(sharesToSell(draft({ fraction: "0.1" }), undefined)).toBeNull()
  })

  it("does not guess when the sell names the buy it sells", () => {
    expect(sharesToSell(draft({ fraction: "0.1", entry_price: "8.10" }), account("9.4"))).toBeNull()
  })
})

describe("answerLabel", () => {
  const sell = draft({ fraction: "0.1" })
  it("asks how much before it offers a sale the post gave no size for", () => {
    expect(answerLabel(draft({}), [account("9.4")], null, 41.32)).toBe("Pick how much")
  })

  it("says the shares and what they come to, or the price the post named", () => {
    expect(answerLabel(sell, [account("9.4")], null, 41.32)).toBe("Sell 0.94 shares, about $38.84")
    expect(answerLabel(sell, [account("9.4")], null, null)).toBe("Sell 0.94 shares")
    expect(answerLabel(draft({ fraction: "0.1", price: "7.95" }), [account("9.4")], null, 41.32)).toBe("Sell 0.94 shares at $7.95")
  })

  it("adds up the accounts, and falls back to the part when one holding is not known", () => {
    expect(answerLabel(sell, [account("9.4"), account("0.6", "b")], null, null)).toBe("Sell 1 share in 2 accounts")
    expect(answerLabel(sell, [account("9.4"), account("0", "b")], null, 41.32)).toBe("Sell 10% of CIFR in 2 accounts")
    expect(answerLabel(sell, [], null, 41.32)).toBe("Sell 10% of CIFR")
  })

  it("says what a buy spends, never more than the part of a full position", () => {
    const buy = draft({ action: "buy", symbol: "SOXL", price: "45.8", fraction: "0.1666666666666666666666666667" })
    expect(answerLabel(buy, [account("0")], 1520, null)).toBe("Buy $253.33 of SOXL at $45.80")
    expect(answerLabel(buy, [account("0")], null, null)).toBe("Buy SOXL at $45.80")
  })
})

describe("answerDraft", () => {
  const call = (...calls: object[]) => ({ calls }) as never
  it("is for one trade; several or none go to the full sheet", () => {
    expect(answerDraft(call({ action: "buy", symbol: "F", price: null }))?.symbol).toBe("F")
    expect(answerDraft(call())).toBeNull()
    expect(answerDraft(call({ action: "buy", symbol: "F", price: null }, { action: "buy", symbol: "X", price: null }))).toBeNull()
  })
})
