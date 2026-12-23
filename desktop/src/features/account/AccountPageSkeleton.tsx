import { Skeleton } from "@/components/arc/skeleton/skeleton"
import frame from "@/features/shell/frame.module.css"
import styles from "./account.module.css"

/** The account page's two panels with every number still to come. */
export function AccountPageSkeleton() {
  return (
    <div className={styles.page} aria-busy="true">
      <div className={styles.layout}>
        <div className={`${frame.panel} ${styles.main} ${styles.loading}`}>
          <Skeleton label="Loading account" lines={2} />
          <Skeleton label="Loading balance" lines={6} />
          <Skeleton label="Loading holdings" lines={5} />
        </div>
        <div className={`${frame.panel} ${styles.side} ${styles.loading}`}>
          <Skeleton label="Loading calls" lines={6} />
          <Skeleton label="Loading limits" lines={3} />
        </div>
      </div>
    </div>
  )
}
