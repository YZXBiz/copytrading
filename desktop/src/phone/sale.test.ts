import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { type DesktopApi, QUESTION_TIMED_OUT } from "../../shared/contract"
import { askHere } from "./ask"
import { type Sale, startSale } from "./sale"

const plan = { symbol: "SOXL", qty: "6.68", limit_price: "64.30", side: "sell" }
const QUESTION = "Sell 6.68 SOXL at $64.30 or better from paper-1?\n\nThis places a paper order."
const outcome = (status: string) => ({ ok: true, value: { status, filled_qty: "6.68", filled_avg_price: "65.61" } })

/** A Mac that asks before every sale and then answers with the next of `results`. */
function mac(results: unknown[], { preview = {}, breaks = false } = {}) {
  const sent: string[] = []
  const api = {
    read: { previewLotSale: async () => ({ ok: true, value: { plan, fresh_price: "65.64", lot_remaining_qty: "6.68", reasons: [], ...preview } }) },
    act: {
      confirmLotSale: async (params: { sale: { command_id: string } }) => {
        if (breaks) return { ok: false, error: "Your Mac did not answer." }
        if (!(await askHere.get(params)!(QUESTION))) return { ok: false, error: "Cancelled.", cancelled: true }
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
  expect(last()).toMatchObject({ name: "ready", text: QUESTION, qty: "6.68", price: "65.64" })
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

it("a connection lost before the slide sold nothing, so there is nothing to check again", async () => {
  const { last } = run(mac([], { breaks: true }).api)
  await settle()
  expect(last()).toEqual({ name: "blocked", why: ["Your Mac did not answer."] })
})

it("a slide after the Mac gave up on the question sold nothing either", async () => {
  const { last } = run(mac([{ ok: false, error: QUESTION_TIMED_OUT }]).api)
  await settle()
  ;(last() as Extract<Sale, { name: "ready" }>).sell()
  await settle()
  expect(last()).toEqual({ name: "blocked", why: [QUESTION_TIMED_OUT] })
})

it("once an answer is lost, a later timeout never says nothing was sent", async () => {
  const { last } = run(mac([{ ok: false, error: "Your Mac did not answer." }, { ok: false, error: QUESTION_TIMED_OUT }]).api)
  await settle()
  ;(last() as Extract<Sale, { name: "ready" }>).sell()
  await settle()
  ;(last() as Extract<Sale, { name: "unsure" }>).again()
  await settle()
  expect(last()).toMatchObject({ name: "unsure" })
})

it("an engine error after the slide may have gone out", async () => {
  const { last } = run(mac([{ ok: false, error: "confirm_failed" }]).api)
  await settle()
  ;(last() as Extract<Sale, { name: "ready" }>).sell()
  await settle()
  expect(last()).toMatchObject({ name: "unsure" })
})

it("says why when it can't go out, and when the buy changed since the sheet opened", async () => {
  const refused = run(mac([], { preview: { plan: null, reasons: ["outside_session"] } }).api)
  const moved = run(mac([], { preview: { lot_remaining_qty: "3.34" } }).api)
  await settle()
  expect(refused.last()).toMatchObject({ name: "blocked", why: [expect.any(String)] })
  expect(moved.last()).toMatchObject({ name: "blocked", why: [expect.stringContaining("now has 3.34 shares")] })
})
