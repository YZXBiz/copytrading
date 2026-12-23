import { useMemo } from "react"
import type { SourceActivity } from "../../../shared/contract"
import { postSteps } from "./post-timeline"
import styles from "./calls.module.css"

/** Each step of the post in order, the reader first and then every account, each with its time; folded away until asked for. Nothing when no step is on record. */
export function PostSteps({ post }: { post: SourceActivity }) {
  const groups = useMemo(() => postSteps(post), [post])
  if (!groups) return null
  return (
    <details className={styles.steps}>
      <summary>Step by step</summary>
      {groups.map((group) => (
        <div key={group.id} className={styles.stepGroup}>
          <p>{group.name}</p>
          <ol>
            {group.steps.map((step, index) => (
              <li key={index} data-failed={step.failed || undefined}>
                <time>{step.at}</time>
                <span>
                  {step.label}
                  {step.wait && ` (${step.wait})`}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </details>
  )
}
