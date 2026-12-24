import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { DesktopApi } from "../../shared/contract"
import { type Sale, startSale } from "./sale"

const asked = vi.hoisted(() => ({ dialog: vi.fn(async () => false) }))
vi.mock("./ask", () => ({ askHere: new WeakMap(), askOwner: asked.dialog }))
const { askHere } = await import("./ask")

const plan = { symbol: "SOXL", qty: "6.68", limit_price: "64.30", side: "sell" }
const QUESTION = "Sell 6.68 SOXL at $64.30 or better from paper-1?\n\nThis places a paper order."
const outcome = (status: string) => ({ ok: true, value: { status, filled_qty: "6.68", filled_avg_price: "65.61" } })

/** A Mac that asks `text` before every sale and then answers with the next of `results`. */
function mac(results: unknown[], { text = QUESTION, preview = {} } = {}) {
  const sent: string[] = []
  const api = {
    read: { previewLotSale: async () => ({ ok: true, value: { plan, fresh_price: "65.64", lot_remaining_qty: "6.68", reasons: [], ...preview } }) },
    act: {
      confirmLotSale: async (params: { sale: { command_id: string } }) => {
        if (!(await askHere.get(params)!(text))) return { ok: false, error: "Cancelled.", cancelled: true }
        sent.push(params.sale.command_id)
        return results.shift()
      },
    },
  } as unknown as DesktopApi
  return { api, sent }
}

const run = (api: DesktopApi) => {
  const said: Sale[] = []
  const stop = startSale({ accountId: "paper-1", lotId: "buy-1", held: "6.68", qty: "6.68" }, (sale) => said.push(sale), api)
  return { said, stop, last: () => said.at(-1)! }
}
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it("sends nothing until the owner slides, then follows the same sale until it is filled", async () => {
  const { api, sent } = mac([outcome("accepted"), outcome("filled")])
  const { said, last } = run(api)
  await settle()
  expect(last()).toMatchObject({ name: "ready", plan, price: "65.64", money: "This places a paper order." })
  expect(sent).toEqual([])
  ;(last() as Extract<Sale, { name: "ready" }>).sell()
  await settle()
  expect(last()).toMatchObject({ name: "done", result: { status: "accepted" } })
  await vi.advanceTimersByTimeAsync(1500)
  expect(last()).toMatchObject({ name: "done", result: { status: "filled" } })
  expect(said.map((s) => s.name)).toEqual(["ready", "selling", "done", "done"])
  expect(new Set(sent).size).toBe(1)
})

it("answers no when the sheet closes or another amount is chosen", async () => {
  const { api, sent } = mac([outcome("filled")])
  const { stop, last } = run(api)
  await settle()
  const ready = last()
  stop()
  await settle()
  expect(last()).toBe(ready)
  expect(sent).toEqual([])
})

it("a lost answer is asked about with the same sale, never a second one", async () => {
  const { api, sent } = mac([{ ok: false, error: "Your Mac did not answer." }, outcome("filled")])
  const { last } = run(api)
  await settle()
  ;(last() as Extract<Sale, { name: "ready" }>).sell()
  await settle()
  expect(last()).toMatchObject({ name: "unsure" })
  ;(last() as Extract<Sale, { name: "unsure" }>).again()
  await settle()
  expect(last()).toMatchObject({ name: "done" })
  expect(sent).toHaveLength(2)
  expect(sent[0]).toBe(sent[1])
})

it("shows a question that is not about this plan in the Mac's own words instead of behind the slide", async () => {
  const { api, sent } = mac([], { text: "Sell 60 SOXL at $1.00 or better from live-1?\n\nThis places a real order with real money." })
  const { said } = run(api)
  await settle()
  expect(asked.dialog).toHaveBeenCalledOnce()
  expect(said).toEqual([])
  expect(sent).toEqual([])
})

it("says why when it can't go out, and when the buy changed since the sheet opened", async () => {
  const refused = run(mac([], { preview: { plan: null, reasons: ["outside_session"] } }).api)
  const moved = run(mac([], { preview: { lot_remaining_qty: "3.34" } }).api)
  await settle()
  expect(refused.last()).toMatchObject({ name: "blocked", why: [expect.any(String)] })
  expect(moved.last()).toMatchObject({ name: "blocked", why: [expect.stringContaining("now has 3.34 shares")] })
})
