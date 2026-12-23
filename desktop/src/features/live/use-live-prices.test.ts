import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { keyOf, livePrice, watch } from "./use-live-prices"

// Each tick by hand, and no window.
let tick: (() => void) | null = null
vi.mock("@/lib/visible-interval", () => ({
  everyWhileVisible: (run: () => void) => {
    tick = run
    run()
    return () => {
      tick = null
    }
  },
}))
vi.mock("./live", () => ({ TICK_MS: 5000, markPrice: (quote: { price: number | null }) => quote.price }))

const getQuote = vi.fn()
const settle = () => new Promise((done) => setTimeout(done))
beforeEach(() => {
  getQuote.mockReset().mockResolvedValue({ ok: true, value: { price: 10 } })
  vi.stubGlobal("window", { location: { search: "" }, copytrading: { read: { getQuote } } })
})
afterEach(() => vi.unstubAllGlobals())

describe("the window's one set of live prices", () => {
  const soxl = keyOf("a", "SOXL")

  it("asks once for a stock however many places show it, and stops when the last one goes", async () => {
    const stops = [watch([soxl]), watch([soxl]), watch([soxl, keyOf("a", "F")])]
    await settle()
    expect(getQuote.mock.calls.map(([q]) => q.symbol)).toEqual(["SOXL", "F"])
    expect(livePrice(soxl)).toBe(10)
    stops[2]!()
    stops[0]!()
    tick!()
    expect(getQuote).toHaveBeenCalledTimes(3)
    stops[1]!()
    expect(tick).toBeNull()
    expect(livePrice(soxl)).toBeNull()
  })

  it("keeps the last live price when a quote is stale or fails", async () => {
    const stop = watch([soxl])
    await settle()
    for (const answer of [{ ok: true, value: { price: null } }, { ok: false, error: "no" }]) {
      getQuote.mockResolvedValueOnce(answer)
      tick!()
      await settle()
      expect(livePrice(soxl)).toBe(10)
    }
    stop()
  })
})
