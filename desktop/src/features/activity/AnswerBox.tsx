import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/arc/button/button"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { useToastStack } from "@/components/arc/toast-stack/toast-stack"
import desk from "@/components/desk/desk.module.css"
import { MODE_REASON, isValid, reviewMode, toInstruction, withMarketPrice } from "@/features/account/manual-draft"
import { outcomeProblems, previewProblems } from "@/features/account/manual-preview"
import { sourceKey } from "@/features/account/skipped-calls"
import { livePrice } from "@/features/account/quote"
import { UNDO_MS, skipCalls, unskipCalls } from "@/features/account/skipped-calls"
import { UNSETTLED, useManualOrder } from "@/features/account/use-manual-order"
import { useQuotes } from "@/features/account/use-quotes"
import { type WaitingCall, copyLabel, whyWaits } from "@/features/account/waiting"
import { refusalReason } from "@/lib/reasons"
import { useKeys } from "@/lib/use-keys"
import { answerDraft, answerLabel, answerParts, chosenPart } from "./answer"
import type { CallRow } from "./call-rows"
import { useCalls } from "./calls-store"
import { endOfTradingDay, expiresText } from "./deadline"
import styles from "./calls.module.css"

/**
 * Answers a call that waits: why it waits, how much, and one button that says what it does. Pressing it checks the order with the
 * engine and asks the owner to confirm the engine's own plan; nothing goes out before that. "Change it" opens the full sheet.
 */
export function AnswerBox({ row, call, onReview }: { row: CallRow; call: WaitingCall; onReview: () => void }) {
  const { accounts: all, config, now, status, select, changed } = useCalls()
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
  const tell = (what: string, description: string) => toast({ type: "warning", title: `${what}: ${row.title}`, description, action: { label: "Open", onClick: () => select(row.id) } })

  async function send() {
    if (!canSend || busy || !ready) return
    // Orders whose answer never came are sent again as they are: the engine takes each id once, so a retry can't buy or sell twice.
    const orders = order.unsettled ? order.ready : await order.check([toInstruction(ready)], call.accountIds)
    // Never ask to confirm one call while another is on screen.
    if (!here.current) return void tell("Not sent", "You opened another call before confirming it.")
    if (orders.length === 0) return
    const came = await order.place(orders)
    if (came === "cancelled") return order.unsettled ? undefined : order.reset()
    if (here.current && came === "sent") select(row.id)
    if (!here.current && came === "refused") tell("Refused", "Open the call and press again to see why.")
    if (!here.current && came === "unknown") tell("No answer yet", UNSETTLED)
    changed()
  }

  function skip() {
    if (busy) return
    const id = sourceKey(call.source)
    skipCalls([id])
    // On to the next call that waits; Undo comes back to this one.
    select(null)
    toast({
      type: "info",
      title: `Skipped: ${row.title}`,
      duration: UNDO_MS,
      action: {
        label: "Undo",
        onClick: () => {
          unskipCalls([id])
          select(row.id)
        },
      },
    })
  }

  const primary = draft ? send : onReview
  useKeys({ c: draft ? () => void send() : onReview, s: skip })

  return (
    <div className={styles.answer} role="group" aria-label="Answer this call">
      <p>
        {why && [why.headline.replace(/^Waiting for you: (.)/, (_, c: string) => c.toUpperCase()), why.note].filter(Boolean).map((line) => (/[.!?]$/.test(line!) ? line : `${line}.`)).join(" ")}{" "}
        {`${expiresText(endOfTradingDay(row.post.source_at), now)}. `}
        {draft && (
          <button type="button" className={styles.link} disabled={busy} onClick={onReview}>
            Change it
          </button>
        )}
      </p>
      {parts.length > 0 && !order.unsettled && (
        <fieldset disabled={busy}>
          <SegmentedControl
            className={`${desk.track} ${desk.fill}`}
            label="How much to sell"
            value={chosenPart(draft!, parts)}
            onValueChange={(fraction) => {
              order.reset()
              setDraft((d) => d && { ...d, fraction })
            }}
            options={parts}
          />
        </fieldset>
      )}
      {!on && <p>Copying is paused, so nothing can be placed yet.</p>}
      {[...new Set(problems)].map((problem) => (
        <p key={problem} role="alert">
          {problem}
        </p>
      ))}
      {order.unsettled && !busy && <p>{UNSETTLED}</p>}
      <div className={styles.go}>
        <Button type="button" loading={busy} disabled={draft ? !canSend : !on} onClick={() => void primary()}>
          {ready ? answerLabel(ready, accounts, { post: call.source, config, now: market === null ? null : Number(market) }) : call.calls.length > 1 ? `Review ${call.calls.length} trades` : copyLabel(call)}
          <kbd className={styles.key}>C</kbd>
        </Button>
        <Button type="button" variant="ghost" onClick={skip}>
          Skip
          <kbd className={styles.key}>S</kbd>
        </Button>
      </div>
    </div>
  )
}
