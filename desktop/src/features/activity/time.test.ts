import { describe, expect, it } from "vitest"
import { dayLabel } from "./time"

// Built from local parts so the days hold in any time zone.
const at = (day: number, hour: number) => new Date(2026, 10, day, hour).toISOString()
const NOW = new Date(2026, 10, 3, 21)

describe("dayLabel", () => {
  it("names today and yesterday, and an older day by its weekday and date", () => {
    expect([at(3, 1), at(2, 23), at(1, 12)].map((day) => dayLabel(day, NOW))).toEqual(["Today", "Yesterday", "Sunday, Nov 1"])
  })
})
