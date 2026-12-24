import { useEffect, useState } from "react"
import type { WaitingCall } from "@/features/account/waiting"
import { ManualReviewSheet } from "@/features/account/ManualReviewSheet"
import { UNSETTLED } from "@/features/account/use-manual-order"
import type { CallRow } from "@/features/activity/call-rows"
import { useCalls } from "@/features/activity/calls-store"
import { PostQuote } from "@/features/activity/PostQuote"
import { PostSteps } from "@/features/activity/PostSteps"
import { ReadAs } from "@/features/activity/ReadAs"
import { repliesTo } from "@/features/activity/replies"
import { useAnswer, useSkip } from "@/features/activity/use-answer"
import { useCallPrice } from "@/features/activity/use-call-price"
import { type Route, href } from "@/features/shell/route"
import { money, monthDay, signedPercent } from "@/lib/format"
import { Line, toneOf } from "./Line"
import { Choices, Head, Said } from "./parts"
import { goBack } from "./route"
import styles from "./phone.module.css"

function Price({ row, symbol }: { row: CallRow; symbol: string }) {
  const { named, price, moved, line, at } = useCallPrice(row, symbol)
  const trend = line.length > 1 ? line.at(-1)!.value - line[0]!.value : 0
  if (price === null && !named) return null
  return (
    <section aria-label={`Price of ${symbol}`}>
      <div className={styles.prices}>
        {named && <span>{named.stop ? "Stop" : "They said"} <b data-tone="call">{money(named.price)}</b></span>}
        {price !== null && (
          <span>
            Now <b>{money(price)}</b> {moved !== null && <b data-tone={toneOf(moved * 100)}>{signedPercent(moved, 2)}</b>}
          </span>
        )}
      </div>
      {line.length > 1 && <Line values={line.map((p) => p.value)} tone={toneOf(trend)} base={named?.price} dots={named && !named.stop ? [at] : []} label={`${symbol} around the call`} />}
    </section>
  )
}

function Answer({ row, call, go, onReview, onBusy }: { row: CallRow; call: WaitingCall; go: (id: number | null) => void; onReview: () => void; onBusy: (busy: boolean) => void }) {
  const answer = useAnswer(row, call, go)
  const { draft, busy, parts } = answer
  useEffect(() => onBusy(busy), [busy, onBusy])
  return (
    <div className={styles.answer} role="group" aria-label="Answer this call">
      <p>
        {`${answer.why} `}
        {draft && <button type="button" disabled={busy} onClick={onReview}>Change it</button>}
      </p>
      {answer.off && <p>{answer.off}</p>}
      {answer.problems.map((problem) => <p key={problem} role="alert">{problem}</p>)}
      {answer.unsettled && !busy && <p>{UNSETTLED}</p>}
      {parts && <Choices className={styles.parts} label="How much to sell" value={parts.value} options={parts.options} onChange={answer.choose} disabled={busy} />}
      <button type="button" className={styles.solid} disabled={busy || (draft ? !answer.canSend : answer.off !== null)} aria-busy={busy} onClick={() => (draft ? void answer.send() : onReview())}>
        {answer.label}
      </button>
    </div>
  )
}

/** One call: what they said, the price around it, what each account answered, and your answer while it waits. */
export function Call({ id, tab }: { id: number; tab: Route }) {
  const { rows, selected, open, waiting, accounts, nameOf, now, changed } = useCalls()
  const [review, setReview] = useState<CallRow | null>(null)
  // An order on its way cannot be skipped any more.
  const [busy, setBusy] = useState(false)
  // Reads back to an older post when the ones on hand do not reach it.
  useEffect(() => open(id), [id, open])
  // In its place, not on top: Back goes to where the first call was opened from.
  const go = (next: number | null) => {
    const to = next ?? waiting.find((r) => r.id !== id)?.id
    if (to === undefined) goBack(tab)
    else window.location.replace(href("activity", String(to)))
  }
  const skip = useSkip(go)
  const row = selected?.id === id ? selected : null
  if (!row) return <><Head tab={tab} title="Call" /><div className={styles.alone} role="status">{rows === null || selected === null ? "Loading" : "Looking for this call"}</div></>

  const place = waiting.findIndex((r) => r.id === id)
  const today = monthDay(row.post.source_at) === monthDay(now.toISOString())
  const replies = repliesTo(row.post, now, row.state === "skipped")
  return (
    <>
      <Head tab={tab} title={place >= 0 && waiting.length > 1 ? `${place + 1} of ${waiting.length}` : "Call"} action={row.call && <button type="button" className={styles.pill} disabled={busy} onClick={() => skip(row)}>Skip</button>} />
      <article className={styles.scroll}>
        <div className={styles.told}>
          <Said guru={nameOf(row.guruId)} at={row.post.source_at} today={today} />
          <h2>{row.title}</h2>
          <PostQuote post={row.post} guru={nameOf(row.guruId)} />
          <ReadAs post={row.post} />
        </div>
        {row.symbol && <Price key={row.symbol} row={row} symbol={row.symbol} />}
        <div className={styles.told}>
          {replies.map((reply) => (
            <section key={reply.account} aria-label={reply.account}>
              <h3>{reply.account} <small>{[reply.live ? "Live" : null, reply.when].filter(Boolean).join(", ")}</small></h3>
              {reply.lines.map((line, i) => (
                <div key={i}>
                  <p data-tone={line.failed ? "down" : undefined}>{line.text}</p>
                  {line.under && <small>{line.under}</small>}
                </div>
              ))}
            </section>
          ))}
          {row.state !== "talk" && <PostSteps post={row.post} />}
        </div>
      </article>
      {row.call && <Answer key={`${row.id} ${row.title}`} row={row} call={row.call} go={go} onReview={() => setReview(row)} onBusy={setBusy} />}
      {review && (
        <ManualReviewSheet
          source={review.post}
          call={review.call}
          accounts={accounts}
          guruName={nameOf(review.guruId)}
          now={now}
          onClose={() => {
            setReview(null)
            changed()
          }}
        />
      )}
    </>
  )
}
