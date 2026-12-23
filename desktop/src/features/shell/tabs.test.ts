import { describe, expect, it } from "vitest"
import { START, closeTab, openTab, stepTab, tabKey } from "./tabs"

const keys = (tabs: { key: string }[]) => tabs.map((t) => t.key)

describe("tabs", () => {
  it("gives each stock a tab of its own, and every account the same one", () => {
    expect(tabKey({ screen: "stock", id: "SOXL", sub: null })).toBe("stock:SOXL")
    expect(tabKey({ screen: "accounts", id: "main", sub: null })).toBe("accounts")
  })

  it("moves an open tab instead of opening it twice", () => {
    const opened = openTab(START, "stock:SOXL", "#/stock/SOXL")
    expect(keys(opened)).toEqual(["accounts", "activity", "stock:SOXL"])
    expect(openTab(opened, "stock:SOXL", "#/stock/SOXL")).toBe(opened)
    expect(openTab(opened, "accounts", "#/accounts/main")[0]).toEqual({ key: "accounts", hash: "#/accounts/main" })
  })

  it("goes to a neighbour when the open tab closes, and stays put when another does", () => {
    const three = openTab(START, "gurus", "#/gurus")
    expect(closeTab(three, "activity", "activity")).toMatchObject({ go: "#/gurus" })
    expect(closeTab(three, "gurus", "gurus")).toMatchObject({ go: "#/activity" })
    expect(closeTab(three, "gurus", "accounts").go).toBeNull()
  })

  it("never closes the last tab", () => {
    const one = [START[0]!]
    expect(closeTab(one, "accounts", "accounts")).toEqual({ tabs: one, go: null })
  })

  it("steps round both ends", () => {
    expect(stepTab(START, "activity", 1).key).toBe("accounts")
    expect(stepTab(START, "accounts", -1).key).toBe("activity")
  })
})
