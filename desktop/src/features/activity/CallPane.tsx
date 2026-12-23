import { type PointerEvent, useEffect, useRef, useState } from "react"
import { AccountTile, GuruFace } from "@/components/desk/Faces"
import desk from "@/components/desk/desk.module.css"
import { Glyph } from "@/components/desk/Glyph"
import { IconButton } from "@/components/desk/IconButton"
import { ManualReviewSheet } from "@/features/account/ManualReviewSheet"
import { stockHref } from "@/features/stock/stock-link"
import { SymbolMark } from "@/features/stock/TickerLink"
import { dateTime, monthDay, timeOfDay } from "@/lib/format"
import { useKeys } from "@/lib/use-keys"
import { AnswerBox } from "./AnswerBox"
import type { CallRow } from "./call-rows"
import { useCalls } from "./calls-store"
import { PostQuote } from "./PostQuote"
import { PostSteps } from "./PostSteps"
import { PriceCard } from "./PriceCard"
import { ReadAs } from "./ReadAs"
import { repliesTo } from "./replies"
import styles from "./calls.module.css"

export const PANE = { least: 344, most: 560, usual: 392 }
const clamp = (width: number) => Math.max(PANE.least, Math.min(PANE.most, Math.round(width)))

/** The pane's left edge: drag it, or use the arrow keys, to make the pane wider; double-click for its usual width. */
function Grip({ width, onWidth }: { width: number; onWidth: (width: number | null) => void }) {
  const [held, setHeld] = useState(false)
  const move = (event: PointerEvent<HTMLDivElement>) => held && onWidth(clamp(window.innerWidth - event.clientX - 8))
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the pane"
      aria-valuemin={PANE.least}
      aria-valuemax={PANE.most}
      aria-valuenow={width}
      tabIndex={0}
      className={styles.grip}
      data-held={held || undefined}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        setHeld(true)
      }}
      onPointerMove={move}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onDoubleClick={() => onWidth(null)}
      onKeyDown={(event) => {
        const by = event.key === "ArrowLeft" ? 16 : event.key === "ArrowRight" ? -16 : 0
        if (by) onWidth(clamp(width + by))
      }}
    />
  )
}

/** The call beside every page, as the conversation it was: the guru's words and the price around them, what each account answered, and at the bottom your answer when it waits. */
export function CallPane({ width, onWidth }: { width: number; onWidth: (width: number | null) => void }) {
  const { selected, accounts, nameOf, now, setPane, changed } = useCalls()
  const [review, setReview] = useState<CallRow | null>(null)
  // The first call arrives with the pane, piece by piece; the next ones only fade in, so J and K stay quick.
  const opened = useRef(selected?.id)
  useEffect(() => {
    if (opened.current === undefined) opened.current = selected?.id
  }, [selected])
  useKeys({ Escape: () => setPane(false) })
  if (!selected) return null

  const { post } = selected
  const guru = nameOf(selected.guruId)
  const replies = repliesTo(post, now, selected.state === "skipped")
  const today = monthDay(post.source_at) === monthDay(now.toISOString())
  const nobody = post.decision === "trade" && post.destinations.length === 0

  return (
    <aside className={styles.pane} style={{ width }} aria-label="The call">
      <Grip width={width} onWidth={onWidth} />
      <header className={styles.head}>
        <div className={styles.crumb}>
          <span>{guru}</span>
          <Glyph name="right" size={12} />
          <h2>{selected.title}</h2>
        </div>
        <span className={desk.space} />
        {selected.symbol && (
          <IconButton label={`Open ${selected.symbol}`} onClick={() => (window.location.hash = stockHref(selected.symbol!))}>
            <SymbolMark symbol={selected.symbol} size={20} />
          </IconButton>
        )}
        <IconButton label="Close" side="left" onClick={() => setPane(false)}>
          <Glyph name="close" />
        </IconButton>
      </header>

      <div key={`said ${selected.id}`} className={styles.talk} data-swap={opened.current !== selected.id || undefined}>
        <article className={styles.message}>
          <GuruFace name={guru} />
          <header>
            <strong>{guru}</strong>
            <time dateTime={post.source_at} title={dateTime(post.source_at)}>
              {today ? timeOfDay(post.source_at) : dateTime(post.source_at)}
            </time>
          </header>
          <PostQuote post={post} />
          <ReadAs post={post} />
          {selected.symbol && <PriceCard key={selected.symbol} row={selected} symbol={selected.symbol} />}
        </article>

        {replies.map((reply) => (
          <article key={reply.account} className={styles.message}>
            <AccountTile id={reply.account} accounts={accounts} />
            <header>
              <strong title={reply.account}>{reply.account}</strong>
              <span>{[reply.live ? "Live" : null, reply.when].filter(Boolean).join(", ")}</span>
            </header>
            {reply.lines.map((line, i) => (
              <div key={i}>
                <p className={`${styles.says} ${line.failed ? desk.down : ""}`}>{line.text}</p>
                {line.under && <p className={styles.under}>{line.under}</p>}
              </div>
            ))}
          </article>
        ))}
        {nobody && <p className={styles.under}>{post.delivery_status === "delivered" ? "No account was asked to act on this post." : "No account has acted on this post yet."}</p>}
        {selected.state !== "talk" && <PostSteps post={post} />}
      </div>

      {selected.call && <AnswerBox key={`answer ${selected.id} ${selected.title}`} row={selected} call={selected.call} onReview={() => setReview(selected)} />}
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
    </aside>
  )
}
