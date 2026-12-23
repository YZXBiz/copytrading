import { describe, expect, it } from "vitest"
import { dayChange } from "./model"

describe("dayChange", () => {
  it("is a fraction of yesterday's close", () => {
    const account = { balance: { day_change_usd: "-15.19", previous_close_equity: "2715.27" } } as never
    expect(dayChange(account)?.fraction).toBeCloseTo(-0.005594, 5)
  })
})
