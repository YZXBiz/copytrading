import { useMemo } from "react"
import type { SourceActivity } from "../../../shared/contract"
import { postSteps } from "./post-timeline"
import styles from "./post-detail.module.css"

/** Each step of the post in order, the reader first and then every account, each with its time. Nothing when no step is on record. */
export function PostSteps({ post, accountId }: { post: SourceActivity; accountId: string | null }) {
  const groups = useMemo(() => postSteps(post, accountId), [post, accountId])
  if (!groups) return null
  return (
    <section aria-labelledby={`steps-${post.sequence}`} className={styles.section}>
      <h3 id={`steps-${post.sequence}`} className={styles.stepsTitle}>
        Step by step
      </h3>
      {groups.map((group) => (
        <div key={group.id} className={styles.stepGroup}>
          <p className={styles.stepWho}>{group.name}</p>
          <ol className={styles.steps}>
            {group.steps.map((step, index) => (
              <li key={index} data-failed={step.failed || undefined}>
                <span className={styles.stepAt}>{step.at}</span>
                <span>
                  {step.label}
                  {step.wait && <span className={styles.stepWait}>{step.wait}</span>}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}
