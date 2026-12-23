import type { ManualCorrectionRequest, ManualOrderPlan, ManualPreviewRequest, ManualConfirmation, Result } from "../../../shared/contract"
import { priceNow } from "./prices"
import { posts } from "./people"

// Orders the owner sends by hand, answered as the engine would: the correction is recorded, each trade is planned at the sample price,
// and a confirmed one fills on the post it came from. Nothing is asked first: the confirmation is the main process's, outside the fixtures.

type Params = Record<string, unknown> | undefined
const NOW = "2026-11-03T21:00:00Z"
const FULL = 1000
/** Shares held of what the sample calls sell. */
const HELD = 6.68

/** COPYTRADING_FIXTURE_STATE=answer-lost: the first confirmed orders go through but their answer never comes, as when the engine is cut off. */
const LOST = process.env.COPYTRADING_FIXTURE_STATE === "answer-lost"
let lose = LOST
const taken = new Set<string>()

const corrections = new Map<string, ManualCorrectionRequest>()
const plans = new Map<string, { plan: ManualOrderPlan; correction: ManualCorrectionRequest }>()
const ok = <T>(value: T): Promise<Result<T>> => new Promise((done) => setTimeout(() => done({ ok: true, value }), 150))

export const byHandReads: Record<string, (params: Params) => Promise<Result<unknown>>> = {
  previewManualOrder: (params) => {
    const request = params?.preview as ManualPreviewRequest
    const correction = corrections.get(request.correction_id)!
    const instruction = correction.instructions[request.instruction_index]!
    const buy = instruction.action === "buy"
    const price = instruction.price ?? priceNow(instruction.symbol).toFixed(2)
    const budget = Number(instruction.usd_amount ?? FULL * Number(instruction.fraction ?? 1))
    const plan: ManualOrderPlan = {
      side: buy ? "buy" : "sell", position_intent: buy ? "buy_to_open" : "sell_to_close", type: "limit", limit_price: price, symbol: instruction.symbol,
      qty: (buy ? budget / Number(price) : HELD * Number(instruction.fraction ?? 1)).toFixed(4), source_price: price, entry_tolerance_pct: "0", lot_id: null, entry_price: price,
      session: "regular", requested_usd: buy ? String(budget) : null, budget_usd: buy ? String(budget) : null, limited_by: null,
    }
    plans.set(request.preview_id, { plan, correction })
    return ok({
      request, broker_account_id: "sample", environment: "paper", correction_revision: 1, source_at: NOW, source_age_seconds: 60, instruction, created_at: NOW, expires_at: NOW,
      session: "regular", quote: null, fresh_price: price, plan, limit_price: price, checks: [], reasons: [], facts_sha256: "", configuration_sha256: "",
    })
  },
}

export const byHandActs: Record<string, (params: Params) => Promise<Result<unknown>>> = {
  saveManualCorrection: (params) => {
    const correction = params?.correction as ManualCorrectionRequest
    corrections.set(correction.correction_id, correction)
    return ok({ correction: { ...correction, revision: 1, source_revision: 1, source_at: NOW, source_text: "", recorded_at: NOW }, accounts: correction.selected_account_ids.map((account_id) => ({ account_id, status: "recorded", reason: null })) })
  },
  confirmManualOrders: (params) => {
    const lost = lose
    lose = false
    const answer = ok({
      outcomes: (params?.commands as ManualConfirmation[]).map((request) => {
        const { plan, correction } = plans.get(request.preview_id)!
        const client_id = `manual-${request.command_id}`
        // Pressed again after a lost answer, it must be the same order.
        if (LOST && taken.size > 0 && !taken.has(request.command_id)) return { account_id: request.account_id, command_id: request.command_id, result: null, error: "sent_twice" }
        taken.add(request.command_id)
        const post = posts.find((p) => p.source_id === correction.source_id)?.destinations.find((d) => d.account_id === request.account_id)
        if (!lost) post?.orders?.push({
          client_id, symbol: plan.symbol, side: plan.side, status: "filled", quantity: plan.qty, filled_quantity: plan.qty, limit_price: plan.limit_price, average_fill_price: plan.limit_price,
          broker_id: "sample", created_at: NOW, instruction_index: 0, requested_usd: plan.requested_usd, budget_usd: plan.budget_usd,
        })
        return {
          account_id: request.account_id, command_id: request.command_id, error: null,
          result: { command: { request, correction_id: correction.correction_id, source_id: correction.source_id, instruction_index: 0, confirmed_at: NOW, state: "sent", reason: null, client_id }, status: "sent", reason: null, client_id, broker_order_id: "sample", order_status: "filled", filled_qty: plan.qty },
        }
      }),
    })
    return lost ? answer.then(() => ({ ok: false, error: "The engine did not answer in time." })) : answer
  },
}
