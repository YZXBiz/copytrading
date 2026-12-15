import { Skeleton } from "@/components/arc/skeleton/skeleton"
import styles from "./activity.module.css"

/** The page's layout with everything still to come: the day's line, then its posts. */
export function ActivitySkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading posts" className={styles.page}>
      <Skeleton label="Loading the day" lines={1} />
      <Skeleton label="Loading posts" lines={6} avatar />
    </div>
  )
}
