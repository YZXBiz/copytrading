import { useEffect, useRef, useState } from "react"
import { useToastStack } from "@/components/arc/toast-stack/toast-stack"
import { MODE_REASON, isValid, reviewMode, toInstruction, withMarketPrice } from "@/features/account/manual-draft"
import { outcomeProblems, previewProblems } from "@/features/account/manual-preview"
import { livePrice } from "@/features/account/quote"
import { UNDO_MS, skipCalls, sourceKey, unskipCalls } from "@/features/account/skipped-calls"
import { UNSETTLED, useManualOrder } from "@/features/account/use-manual-order"
import { useQuotes } from "@/features/account/use-quotes"
import { type WaitingCall, copyLabel, whyWaits } from "@/features/account/waiting"
import { onPhone } from "@/lib/from-main"
import { refusalReason } from "@/lib/reasons"
import { answerDraft, answerLabel, answerParts, chosenPart } from "./answer"
import type { CallRow } from "./call-rows"
import { useCalls } from "./calls-store"
import { endOfTradingDay, expiresText } from "./deadline"

/** Shows a call; null goes on to the next one that waits. */
type Go = (id: number | null) => void

/** Skips a call and goes on to the next one that waits; Undo comes back to it. */
export function useSkip(go: Go) {
  const { toast } = useToastStack()
  return (row: CallRow) => {
    const id = sourceKey(row.post)
    skipCalls([id])
    go(null)
    toast({
      type: "info",
      title: `Skipped: ${row.title}`,
      duration: UNDO_MS,
      action: {
        label: "Undo",
        onClick: () => {
          unskipCalls([id])
          go(row.id)
        },
      },
    })
  }
}

/**
 * Everything an answer to a waiting call needs, for the Mac's pane and the phone's page alike: how much, whether it can go, what its button
 * says and what stopped it. Sending checks the order with the engine and asks the owner to confirm the engine's own plan; nothing goes out before that.
 */
export function useAnswer(row: CallRow, call: WaitingCall, go: Go) {
  const { accounts: all, config, now, status, changed } = useCalls()
  const { toast } = useToastStack()
  const [asked] = useState(() => answerDraft(call))
  const [draft, setDraft] = useState(asked)
  const order = useManualOrder(call.source.source_id, MODE_REASON[reviewMode(call)])
  const accounts = all.filter((a) => call.accountIds.includes(a.account_id))
  const first = accounts[0]?.account_id ?? null
  const { quotes } = useQuotes(first, draft ? [draft.symbol] : [])

  const quote = draft ? (quotes[draft.symbol] ?? null) : null
  const market = draft ? livePrice(quote, draft.isSell, now) : null
  const ready = draft && withMarketPrice(draft, market)
  const on = status?.state === "running" || status?.state === "degraded"
  const busy = order.checking || order.sending
  const canSend = on && ready !== null && isValid(ready) && !!call.source.source_id && accounts.length > 0 && !order.sent

  // A post the reader could not read says so right under its words; saying it here again would be noise.
  const why = first && call.source.reading ? whyWaits(call, first) : null
  const parts = asked ? answerParts(asked) : []
  // What stopped it: the engine refused the order, an account did not take it, or the broker turned it down.
  const problems = [
    order.error,
    ...(order.saved?.accounts ?? []).filter((a) => a.status !== "recorded").map((a) => `${a.account_id}: ${refusalReason(a.reason ?? a.status)}`),
    ...order.checks.flatMap((c) => [...(c.preview ? previewProblems(c.preview) : []), c.error, ...outcomeProblems(order.outcomes[c.commandId])]),
  ].filter((line): line is string => Boolean(line))

  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  /** The owner went on to another call meanwhile: this one's news has no box to show in. */
  const tell = (what: string, description: string) => toast({ type: "warning", title: `${what}: ${row.title}`, description, action: { label: "Open", onClick: () => go(row.id) } })

  async function send() {
    if (!canSend || busy || !ready) return
    // Orders whose answer never came are sent again as they are: the engine takes each id once, so a retry can't buy or sell twice.
    const orders = order.unsettled ? order.ready : await order.check([toInstruction(ready)], call.accountIds)
    // Never ask to confirm one call while another is on screen.
    if (!here.current) return void tell("Not sent", "You opened another call before confirming it.")
    if (orders.length === 0) return
    const came = await order.place(orders)
    if (came === "cancelled") return order.unsettled ? undefined : order.reset()
    if (here.current && came === "sent") go(row.id)
    if (!here.current && came === "refused") tell("Refused", "Open the call and press again to see why.")
    if (!here.current && came === "unknown") tell("No answer yet", UNSETTLED)
    changed()
  }

  const choice = parts.length > 0 && !order.unsettled ? { options: parts, value: chosenPart(draft!, parts) } : null
  return {
    /** The one trade it asks for; null when it asks for several or none, which the full sheet handles. */
    draft,
    accounts,
    /** Why nothing can be placed at all; null when copying is on. */
    off: on ? null : status ? "Copying is paused, so nothing can be placed yet." : `Waiting for ${onPhone() ? "your Mac" : "the engine"} to answer.`,
    busy,
    canSend,
    unsettled: order.unsettled,
    problems: [...new Set(problems)],
    /** Why it waits, and until when. */
    why: [
      ...[why?.headline.replace(/^Waiting for you: (.)/, (_, c: string) => c.toUpperCase()), why?.note].filter((line): line is string => Boolean(line)).map((line) => (/[.!?]$/.test(line) ? line : `${line}.`)),
      `${expiresText(endOfTradingDay(row.post.source_at), now)}.`,
    ].join(" "),
    /** How much to sell; null when there is nothing to choose. */
    parts: choice,
    choose: (fraction: string) => {
      order.reset()
      setDraft((d) => d && { ...d, fraction })
    },
    label: ready ? answerLabel(ready, accounts, { post: call.source, config, now: market === null ? null : Number(market) }) : call.calls.length > 1 ? `Review ${call.calls.length} trades` : copyLabel(call),
    send,
  }
}
