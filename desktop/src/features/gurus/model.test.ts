import { describe, expect, it } from "vitest"
import type { AccountOverview, TradingConfiguration } from "../../../shared/contract"
import { guruDirectory, guruHoldings, guruStats, trendRows } from "./model"

const NOW = new Date("2026-11-03T21:00:00Z")

const config = {
  accounts: [
    { id: "paper-1", environment: "paper" },
    { id: "live-1", environment: "live" },
  ],
  profiles: [
    { guru_id: "z", display_name: "Zhao", profile_revision: "rev-z" },
    { guru_id: "a", display_name: "Ann", profile_revision: "rev-a" },
  ],
  routes: [
    { guru_id: "z", profile_revision: "rev-z", connections: [{ account_id: "paper-1" }, { account_id: "live-1" }] },
    { guru_id: "z", profile_revision: "rev-z", connections: [{ account_id: "paper-1" }] },
    { guru_id: "a", profile_revision: "rev-a", connections: [{ account_id: "paper-1" }] },
  ],
} as unknown as TradingConfiguration

describe("guruDirectory", () => {
  it("names each guru by profile, sorted, with each account once", () => {
    const gurus = guruDirectory(config)
    expect(gurus.map((g) => g.name)).toEqual(["Ann", "Zhao"])
    // Each opens its own sheet in Connections, which lists the setup's routes in order.
    expect(gurus.map((g) => g.setupIndex)).toEqual(gurus.map((g) => config.routes.findIndex((r) => r.guru_id === g.id)))
    expect(gurus[1]!.accounts).toEqual([
      { id: "paper-1", environment: "paper" },
      { id: "live-1", environment: "live" },
    ])
  })

  it("is empty without a saved setup", () => {
    expect(guruDirectory(null)).toEqual([])
  })
})

describe("guruStats", () => {
  it("shows no counts before the day is read, never a zero it has not counted", () => {
    expect(guruStats(undefined, 0, false)).toEqual({ postsToday: null, tradedToday: null, waiting: 0 })
    expect(guruStats(undefined, 0, true)).toMatchObject({ postsToday: 0, tradedToday: 0 })
  })
})

describe("guruHoldings", () => {
  const lot = (guru: string | null, qty: string, avg: string, pl: string) => ({ lot_id: "l", guru_id: guru, posted_at: null, remaining_qty: qty, average_price: avg, unrealized_pl: pl })
  const account = (id: string): AccountOverview =>
    ({
      account_id: id,
      positions: [
        { symbol: "A", lots: [lot("z", "2", "10", "5"), lot("a", "1", "10", "1")] },
        { symbol: "B", lots: [lot("z", "1", "30", "-2"), lot("z", "0", "99", "9")] },
      ],
    }) as unknown as AccountOverview

  it("totals what a guru's calls cost and how they stand, across the setup's accounts only", () => {
    const holdings = guruHoldings("z", [account("paper-1"), account("removed")], new Set(["paper-1"]))
    expect(holdings).toEqual({ cost: 50, gain: 3, stocks: 2 })
  })

  it("is nothing while nothing from the guru is held", () => {
    expect(guruHoldings("nobody", [account("paper-1")], new Set(["paper-1"]))).toBeNull()
  })
})

describe("trendRows", () => {
  const series = [
    { day: "2026-10-01", cumulative_usd: "10" },
    { day: "2026-10-20", cumulative_usd: "-5" },
    { day: "2026-11-02", cumulative_usd: "7.5" },
  ]
  it("starts all time from nothing the day before the first sale", () => {
    expect(trendRows(series, null, NOW)).toEqual([{ day: "2026-09-30", value: 0 }, { day: "2026-10-01", value: 10 }, { day: "2026-10-20", value: -5 }, { day: "2026-11-02", value: 7.5 }])
  })
  it("starts a window from what stood before it, and is empty when nothing closed inside it", () => {
    expect(trendRows(series, 30, NOW)).toEqual([{ day: "2026-10-03", value: 10 }, { day: "2026-10-20", value: -5 }, { day: "2026-11-02", value: 7.5 }])
    expect(trendRows(series, 7, new Date("2026-11-20T00:00:00Z"))).toEqual([])
    expect(trendRows([], null, NOW)).toEqual([])
  })
})
