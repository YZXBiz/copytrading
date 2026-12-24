import type { AccountOverviewPage } from "../../../shared/contract"
import desk from "@/components/desk/desk.module.css"
import page from "@/features/account/account.module.css"
import { RegionNote } from "@/features/account/RegionNote"
import { LatestCalls } from "@/features/activity/LatestCalls"
import type { Loaded } from "@/lib/use-result"
import { GuruCard } from "./GuruCard"
import type { Guru } from "./model"
import { manyAccounts, useGuruRows } from "./use-gurus"
import styles from "./gurus.module.css"

/** The gurus side by side, the one whose sales made most first. */
export function GuruLeaderboard({ gurus, accounts, setUpAccountIds }: { gurus: Guru[]; accounts: Loaded<AccountOverviewPage>; setUpAccountIds: Set<string> }) {
  const { rows, failed } = useGuruRows(gurus, accounts.status === "ready" ? accounts.data.items : [], setUpAccountIds)
  return (
    <>
      <header className={desk.bar}>
        <h1>Gurus</h1>
      </header>
      <div className={desk.scroll}>
        {failed && (
          <div className={page.messages}>
            <RegionNote title={failed.title} message={failed.error} onRetry={failed.retry} />
          </div>
        )}
        <section className={styles.board} aria-label="Gurus">
          {rows.map((row) => <GuruCard key={row.guru.id} row={row} where={manyAccounts(gurus)} />)}
        </section>
        <LatestCalls account={null} />
      </div>
    </>
  )
}
