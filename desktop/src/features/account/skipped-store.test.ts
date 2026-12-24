import { afterEach, describe, expect, it, vi } from "vitest"

type List = Record<string, number>

// The page's copy lives in the module, so each test loads a fresh one against a stand-in for main.
async function load({ old = null as string | null, kept = {} as List } = {}) {
  vi.resetModules()
  const main = { list: kept, hold: null as Promise<void> | null }
  const data = new Map(old ? [["skippedWaitingCalls", old]] : [])
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, removeItem: (k: string) => void data.delete(k) })
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: () => {}, removeEventListener: () => {} })
  const read = async () => {
    const value = main.list
    await main.hold
    return { ok: true, value }
  }
  const act = async ({ ids, skipped }: { ids: string[]; skipped: boolean }) => {
    main.list = Object.fromEntries([...Object.entries(main.list).filter(([id]) => !ids.includes(id)), ...(skipped ? ids.map((id) => [id, 1] as const) : [])])
    return { ok: true, value: main.list }
  }
  vi.stubGlobal("window", { copytrading: { read: { getSkippedCalls: vi.fn(read) }, act: { setSkippedCalls: vi.fn(act) } } })
  const store = await import("./skipped-calls")
  return { ...store, main, data }
}

afterEach(() => vi.unstubAllGlobals())

describe("skipping calls", () => {
  it("skips several together, and brings back exactly the ones named", async () => {
    const store = await load()
    await store.skipCalls(["a", "b"])
    await store.skipCalls(["c"])
    await store.unskipCalls(["a", "b"])
    expect(Object.keys(store.main.list)).toEqual(["c"])
    await store.skipCalls([])
    expect(window.copytrading.act.setSkippedCalls).toHaveBeenCalledTimes(3)
  })

  it("moves the list an earlier version kept in the window to main, once", async () => {
    const store = await load({ old: '{"a":1,"b":2}' })
    ;(await store.followSkipped())()
    expect(Object.keys(store.main.list)).toEqual(["a", "b"])
    expect(store.data.size).toBe(0)
    const damaged = await load({ old: "not json", kept: { c: 1 } })
    ;(await damaged.followSkipped())()
    expect([Object.keys(damaged.main.list), damaged.data.size]).toEqual([["c"], 0])
  })

  it("never puts back a call skipped while the list was being read", async () => {
    const store = await load()
    let answer = () => {}
    store.main.hold = new Promise((done) => (answer = done))
    const stop = await store.followSkipped()
    await store.skipCalls(["a"])
    answer()
    await new Promise((done) => setTimeout(done))
    stop()
    expect(store.skippedNow()).toHaveProperty("a")
  })
})
