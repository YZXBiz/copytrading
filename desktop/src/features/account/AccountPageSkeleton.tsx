import { Skeleton } from "@/components/arc/skeleton/skeleton"
import styles from "./account.module.css"

/** The account page with every number still to come. */
export function AccountPageSkeleton() {
  return (
    <div className={styles.loading} aria-busy="true">
      <Skeleton label="Loading account" lines={2} />
      <Skeleton label="Loading balance" lines={6} />
      <Skeleton label="Loading holdings" lines={5} />
    </div>
  )
}
