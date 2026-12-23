import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useMemo, useRef, useState } from "react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { UndoToast, type UndoToastHandle } from "@/components/arc/undo-toast/undo-toast"
import { Message01Icon } from "@/components/icons/Message01Icon"
import { endOfTradingDay, expiresText } from "@/features/activity/deadline"
import { PostPicture } from "@/features/activity/PostPicture"
import { pictureOf, readableText } from "@/features/activity/reading"
import { SymbolMark } from "@/features/stock/TickerLink"
import { dateTime, monthDay, timeOfDay } from "@/lib/format"
import styles from "./account.module.css"
import { sourceKey } from "./post-rows"
import { UNDO_MS, useSkippedCalls } from "./skipped-calls"
import { type WaitingCall, callGain, copyLabel, meaningOf, whyWaits } from "./waiting"

const SKIP = { skip: { label: "Skip", done: "skipped" } }
const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])"

const keyOf = (call: WaitingCall) => sourceKey(call.source)
const newestFirst = (a: WaitingCall, b: WaitingCall) => b.source.source_at.localeCompare(a.source.source_at)

/**
 * The calls waiting for the owner, a card each: Copy opens the review, Skip takes the card away. A skip is kept at once and can
 * be undone for `UNDO_MS`; the skipped call stays in the list, folded away, until then. C and S answer the card in focus, else the first.
 */
export function WaitingCalls({ calls, accountId, canCopy, now, onCopy }: { calls: WaitingCall[]; accountId: string; canCopy: boolean; now: Date; onCopy: (call: WaitingCall) => void }) {
  const skipped = useSkippedCalls()
  const queue = useRef<UndoToastHandle>(null)
  const list = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<WaitingCall[]>([])
  // A skipped call has left `calls` at once, but its card has to stay for Undo to bring it back in place.
  const items = useMemo(() => [...calls, ...held.filter((h) => !calls.some((c) => keyOf(c) === keyOf(h)))].sort(newestFirst), [calls, held])
  const drop = (entries: { key: string }[]) => setHeld((current) => current.filter((h) => !entries.some((e) => e.key === keyOf(h))))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ((key !== "c" && key !== "s") || event.metaKey || event.ctrlKey || event.altKey || event.repeat || event.defaultPrevented) return
      if ((event.target instanceof Element && event.target.closest(TYPING)) || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      const focused = document.activeElement?.closest<HTMLElement>("[data-call]")?.dataset.call
      const call = calls.find((c) => keyOf(c) === focused) ?? calls[0]
      if (!call) return
      event.preventDefault()
      if (key === "s") queue.current?.remove(keyOf(call), "skip")
      else if (canCopy) onCopy(call)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [calls, canCopy, onCopy])

  /** J and K, or the arrows, move between cards. */
  const move = (event: ReactKeyboardEvent<HTMLElement>) => {
    const step = { j: 1, arrowdown: 1, k: -1, arrowup: -1 }[event.key.toLowerCase()]
    if (!step || event.metaKey || event.ctrlKey || event.altKey) return
    const cards = [...(list.current?.querySelectorAll<HTMLElement>("[data-call]") ?? [])].filter((card) => !card.closest("[inert]"))
    const next = cards[cards.indexOf(event.currentTarget) + step]
    if (!next) return
    event.preventDefault()
    next.querySelector("button")?.focus()
  }

  return (
    <section aria-labelledby="waiting-title" ref={list}>
      <header className={styles.sideHead}>
        <h2 id="waiting-title" className={styles.sideTitle}>
          Waiting for you
        </h2>
        {calls.length > 0 && <span className={styles.sideCount}>{calls.length}</span>}
        {calls.length > 1 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => calls.forEach((call) => queue.current?.remove(keyOf(call), "skip"))}>
            Skip all
          </Button>
        )}
      </header>
      {items.length === 0 ? (
        <p className={styles.sideNote}>You're all caught up.</p>
      ) : (
        <div className={styles.cards}>
          <UndoToast<WaitingCall>
            items={items}
            getKey={keyOf}
            label="Calls waiting for you"
            actions={SKIP}
            noun={["call", "calls"]}
            duration={UNDO_MS}
            toastPlacement="viewport"
            ref={queue}
            empty={<p className={styles.sideNote}>You're all caught up.</p>}
            onRemove={(entries) => {
              skipped.skip(entries.map((e) => e.key))
              setHeld((current) => [...current, ...entries.map((e) => e.item)])
            }}
            onUndo={(entries) => {
              skipped.unskip(entries.map((e) => e.key))
              drop(entries)
            }}
            onCommit={drop}
            renderItem={(call, { remove }) => (
              <article className={styles.card} data-call={keyOf(call)} onKeyDown={move}>
                <Call call={call} accountId={accountId} now={now} />
                <div className={styles.cardActions}>
                  <Button type="button" variant={call === items[0] ? "primary" : "secondary"} disabled={!canCopy} title={canCopy ? undefined : "Copying is paused, so nothing can be placed yet."} onClick={() => onCopy(call)}>
                    {copyLabel(call)}
                    <kbd className={styles.key}>C</kbd>
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => remove("skip")}>
                    Skip
                    <kbd className={styles.key}>S</kbd>
                  </Button>
                </div>
              </article>
            )}
          />
        </div>
      )}
    </section>
  )
}

/** What a call asks for, the post it came from, why it waits and until when. */
function Call({ call, accountId, now }: { call: WaitingCall; accountId: string; now: Date }) {
  const { source } = call
  const said = readableText(source)
  const picture = pictureOf(source)
  const symbol = call.calls[0]?.symbol ?? source.instructions[0]?.symbol
  const gain = callGain(call)
  const why = whyWaits(call, accountId)
  return (
    <>
      <div className={styles.cardHead}>
        {symbol ? (
          <SymbolMark symbol={symbol} size={36} />
        ) : (
          <span className={styles.cardMark}>
            <Message01Icon width={18} height={18} aria-hidden="true" />
          </span>
        )}
        <div>
          <h3 className={styles.cardTitle}>{meaningOf(call)}</h3>
          <p className={styles.cardWhen} title={`Posted ${dateTime(source.source_at)}`}>
            {`${monthDay(source.source_at) === monthDay(now.toISOString()) ? timeOfDay(source.source_at) : dateTime(source.source_at)}. ${expiresText(endOfTradingDay(source.source_at), now)}`}
          </p>
        </div>
      </div>
      {/* The post is untrusted Discord text: rendered as text, never as HTML. */}
      {picture && !said ? <PostPicture attachment={picture} /> : <p className={styles.cardPost}>{said || "A picture"}</p>}
      {gain && <Badge tone={gain.change < 0 ? "danger" : "success"}>{gain.line}</Badge>}
      {why && (
        <p className={styles.cardWhy}>
          {why.headline}
          {why.note && ` ${why.note}`}
        </p>
      )}
    </>
  )
}
