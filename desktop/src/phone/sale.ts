import { type LotSaleConfirmation, type LotSalePreview, type LotSaleResult, QUESTION_TIMED_OUT } from "../../shared/contract"
import { movedLine } from "@/features/account/lot-sale"
import { reasonText, refusalLine } from "@/lib/reasons"
import { askHere } from "./ask"

/** Where a sale on the phone stands. `ready` holds the Mac's question, unanswered: `text` is its words, and `sell` says yes to it. */
export type Sale =
  | { name: "checking" }
  | { name: "ready"; text: string; qty: string; price: string | null; sell: () => void }
  | { name: "blocked"; why: string[]; moved?: boolean }
  | { name: "selling" }
  | { name: "unsure"; why: string; again: () => void }
  | { name: "done"; result: LotSaleResult }

export interface SaleRequest {
  accountId: string
  lotId: string
  /** What the buy held when the sheet was opened. */
  held: string
  qty: string
}

const FOLLOW_MS = 1500
const FOLLOWS = 12

/**
 * Checks one sale with the engine and has the Mac ask about it at once, so the sheet shows the Mac's own question and one slide answers it.
 * Calling what this returns answers no to a question still open; a sale already said yes to goes on.
 */
export function startSale({ accountId, lotId, held, qty }: SaleRequest, say: (sale: Sale) => void, { read, act } = window.copytrading): () => void {
  let over = false
  let refuse: (() => void) | null = null
  /** Whether the owner said yes. Until then nothing can have gone out, whatever failed. */
  let agreed = false
  /** Whether an answer was lost after that yes: the first try may have sold, whatever a later one says. */
  let lost = false
  const tell = (sale: Sale) => void (over || say(sale))
  const sale: LotSaleConfirmation = { command_id: `lot-sale-${crypto.randomUUID()}`, preview_id: `lot-sale-preview-${crypto.randomUUID()}`, account_id: accountId, actor: "owner" }

  /** Puts the Mac's question where the sheet shows it. */
  const question = (preview: LotSalePreview) => (text: string) =>
    new Promise<boolean>((answer) => {
      if (over) return answer(false)
      refuse = () => answer(false)
      const sell = () => {
        refuse = null
        agreed = true
        tell({ name: "selling" })
        answer(true)
      }
      tell({ name: "ready", text, qty: preview.plan!.qty, price: preview.fresh_price, sell })
    })

  const confirm = (ask: (text: string) => Promise<boolean>) => {
    const params = { sale }
    askHere.set(params, ask)
    return act.confirmLotSale(params)
  }

  /** The owner said yes to this very sale, so the Mac is told so again to hear how it went: the engine answers a sale it knows with its outcome and never places it twice. */
  const follow = async (result: LotSaleResult) => {
    for (let n = 0; n < FOLLOWS && !over && ["accepted", "prepared", "partially_filled"].includes(result.status); n++) {
      await new Promise((done) => setTimeout(done, FOLLOW_MS))
      const next = await confirm(async () => true)
      if (next.ok) tell({ name: "done", result: (result = next.value) })
    }
  }

  const send = async (ask: (text: string) => Promise<boolean>) => {
    const result = await confirm(ask)
    if (result.ok) {
      tell({ name: "done", result: result.value })
      return follow(result.value)
    }
    if (result.cancelled) return
    if (!agreed || (!lost && result.error === QUESTION_TIMED_OUT)) return tell({ name: "blocked", why: [refusalLine(result.error)] })
    lost = true
    tell({
      name: "unsure",
      why: `${refusalLine(result.error)} Your sale may have gone out. Pressing Check again sends the same sale, never a second one.`,
      again: () => {
        tell({ name: "selling" })
        void send(async () => true)
      },
    })
  }

  const start = async () => {
    const checked = await read.previewLotSale({ preview: { preview_id: sale.preview_id, account_id: accountId, lot_id: lotId, qty } })
    if (over) return
    if (!checked.ok) return tell({ name: "blocked", why: [refusalLine(checked.error)] })
    const moved = movedLine(held, checked.value.lot_remaining_qty)
    if (moved) return tell({ name: "blocked", why: [moved], moved: true })
    if (!checked.value.plan) return tell({ name: "blocked", why: checked.value.reasons.map(reasonText) })
    await send(question(checked.value))
  }
  void start()
  return () => {
    over = true
    refuse?.()
  }
}
