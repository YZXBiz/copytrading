import { useState } from "react"
import type { AccountOverview, SourceActivity } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer"
import { useToastStack } from "@/components/arc/toast-stack/toast-stack"
import { ManualReviewSheet } from "@/features/account/ManualReviewSheet"
import { sourceKey } from "@/features/account/post-rows"
import sheet from "@/features/account/sheet.module.css"
import { UNDO_MS, useSkippedCalls } from "@/features/account/skipped-calls"
import { type WaitingCall, copyLabel, openCall } from "@/features/account/waiting"
import { OutcomeBadge } from "@/features/activity/OutcomeBadge"
import { PostDetail } from "@/features/activity/PostDetail"
import { cardOutcome } from "@/features/activity/outcome"
import { postTime } from "@/features/activity/time"
import styles from "@/features/activity/post-detail.module.css"
import { useResult } from "@/lib/use-result"

/**
 * One post in full, in a drawer beside the page: who and when, how it ended, then the post and what each account did.
 * A call still waiting for the owner is answered here as in the account's queue: Copy opens the review, Skip takes it off the list.
 */
export function GuruPostSheet({
  post,
  guruName,
  now,
  accounts,
  onClose,
  onChanged,
}: {
  post: SourceActivity | undefined
  guruName: string
  now: Date
  /** Every account, for the review to pick the ones the post reached. */
  accounts: AccountOverview[]
  onClose: () => void
  /** The review closed; something may have been placed, so the posts read again. */
  onChanged: () => void
}) {
  // The post stays on screen while the drawer slides out.
  const shown = useDrawerItem(post)
  const skipped = useSkippedCalls()
  const isSkipped = !!shown && skipped.has(sourceKey(shown))
  const outcome = shown ? cardOutcome(shown, now, isSkipped) : null
  const { toast } = useToastStack()
  const [review, setReview] = useState<WaitingCall | null>(null)
  const call = shown ? openCall(shown, { skipped: isSkipped, now }) : null

  const skip = (id: string) => {
    skipped.skip([id])
    toast({ type: "info", title: "Call skipped", duration: UNDO_MS, action: { label: "Undo", onClick: () => skipped.unskip([id]) } })
    onClose()
  }

  return (
    <>
      <Drawer open={post !== undefined} onOpenChange={(next) => !next && onClose()}>
        <DrawerContent title={guruName} description={shown ? postTime(shown.source_at) : undefined} aria-label="The post in full">
          {shown && outcome && (
            <div className={styles.sheet}>
              <div className={styles.outcome}>
                <OutcomeBadge title={outcome.title} tone={outcome.tone} />
              </div>
              <PostDetail post={shown} now={now} skipped={isSkipped} />
            </div>
          )}
          {call && <CallActions call={call} onCopy={() => setReview(call)} onSkip={() => skip(sourceKey(call.source))} />}
        </DrawerContent>
      </Drawer>
      {review && (
        <ManualReviewSheet
          source={review.source}
          call={review}
          accounts={accounts}
          guruName={guruName || null}
          now={now}
          onClose={() => {
            setReview(null)
            onChanged()
          }}
        />
      )}
    </>
  )
}

/** Copy and Skip for a call still waiting. Copying needs the engine running, which is read only while a waiting call is open. */
function CallActions({ call, onCopy, onSkip }: { call: WaitingCall; onCopy: () => void; onSkip: () => void }) {
  const status = useResult(() => window.copytrading.read.getStatus(), "post-sheet", 5000)
  const state = status.status === "ready" ? status.data.state : null
  const off = state !== null && state !== "running" && state !== "degraded"
  return (
    <div className={sheet.footer}>
      <Button type="button" variant="secondary" onClick={onSkip}>
        Skip
      </Button>
      <Button type="button" disabled={state === null || off} title={off ? "Copying is off, so nothing can be placed yet." : undefined} onClick={onCopy}>
        {copyLabel(call)}
      </Button>
    </div>
  )
}
