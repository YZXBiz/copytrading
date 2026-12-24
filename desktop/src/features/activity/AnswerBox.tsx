import { Button } from "@/components/arc/button/button"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import desk from "@/components/desk/desk.module.css"
import { UNSETTLED } from "@/features/account/use-manual-order"
import type { WaitingCall } from "@/features/account/waiting"
import { useKeys } from "@/lib/use-keys"
import type { CallRow } from "./call-rows"
import { useCalls } from "./calls-store"
import { useAnswer, useSkip } from "./use-answer"
import styles from "./calls.module.css"

/** Answers a call that waits: why it waits, how much, and one button that says what it does. "Change it" opens the full sheet. */
export function AnswerBox({ row, call, onReview }: { row: CallRow; call: WaitingCall; onReview: () => void }) {
  const { select } = useCalls()
  const answer = useAnswer(row, call, select)
  const { draft, on, busy, canSend, problems, parts } = answer
  const skipCall = useSkip(select)
  const skip = () => void (busy || skipCall(row))
  const primary = draft ? answer.send : onReview
  useKeys({ c: draft ? () => void answer.send() : onReview, s: skip })

  return (
    <div className={styles.answer} role="group" aria-label="Answer this call">
      <p>
        {`${answer.why} `}
        {draft && (
          <button type="button" className={styles.link} disabled={busy} onClick={onReview}>
            Change it
          </button>
        )}
      </p>
      {parts && (
        <fieldset disabled={busy}>
          <SegmentedControl className={`${desk.track} ${desk.fill}`} label="How much to sell" value={parts.value} onValueChange={answer.choose} options={parts.options} />
        </fieldset>
      )}
      {!on && <p>Copying is paused, so nothing can be placed yet.</p>}
      {problems.map((problem) => (
        <p key={problem} role="alert">
          {problem}
        </p>
      ))}
      {answer.unsettled && !busy && <p>{UNSETTLED}</p>}
      <div className={styles.go}>
        <Button type="button" loading={busy} disabled={draft ? !canSend : !on} onClick={() => void primary()}>
          {answer.label}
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
