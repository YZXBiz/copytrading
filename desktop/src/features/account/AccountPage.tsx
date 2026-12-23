import { useState } from "react"
import type { AccountOverview, Position } from "../../../shared/contract"
import frame from "@/features/shell/frame.module.css"
import { readClock } from "@/lib/clock"
import { useResult } from "@/lib/use-result"
import styles from "./account.module.css"
import { AccountHeader } from "./AccountHeader"
import { ControlNotes, useAccountControl } from "./AccountControl"
import { AccountNotices } from "./AccountNotices"
import { BalanceHero } from "./balance-panel/BalanceHero"
import { useDeepLink } from "./deep-link"
import { Figures } from "./Figures"
import { Holdings, sellable } from "./Holdings"
import { LimitMeters } from "./LimitMeters"
import { LimitsSheet } from "./LimitsSheet"
import { type LotSaleTarget, LotSaleSheet } from "./LotSaleSheet"
import { ManualReviewSheet } from "./ManualReviewSheet"
import { heldPositions } from "./model"
import { LatestPosts } from "./LatestPosts"
import { sourceKey } from "./post-rows"
import { useSkippedCalls } from "./skipped-calls"
import { type WaitingCall, openCall } from "./waiting"
import { WaitingCalls } from "./WaitingCalls"

/** The account page in two panels: the balance with its trades on the line and the holdings, and beside them the calls that wait, what became of the last ones, and the limits. */
export function AccountPage({
  account,
  accounts,
  onRefresh,
  onOpenConnections,
}: {
  account: AccountOverview
  /** Every account, for the ones a post reached. */
  accounts: AccountOverview[]
  onRefresh: () => void
  onOpenConnections: () => void
}) {
  const id = account.account_id
  // One reading of the clock per visit: whether a post still waits depends on its trading day.
  const [now] = useState(readClock)
  const posts = useResult(() => window.copytrading.read.getSourceActivity(), id, 15_000)
  const limits = useResult(() => window.copytrading.read.getLimits({ account_id: id }), id, 15_000)
  const status = useResult(() => window.copytrading.read.getStatus(), id, 5000)
  const skipped = useSkippedCalls()
  const [review, setReview] = useState<WaitingCall | null>(null)
  const [sale, setSale] = useState<LotSaleTarget | null>(null)
  const [editingLimits, setEditingLimits] = useState(false)
  const [limitsSaved, setLimitsSaved] = useState(false)
  const [version, setVersion] = useState(0)

  const guru = limits.status === "ready" && limits.data ? limits.data.guru : null
  const copyingStatus = status.status === "ready" ? status.data : null
  const canEditLimits = limits.status === "ready" && limits.data !== null
  const calls =
    posts.status === "ready"
      ? posts.data.items
          .flatMap((post) => openCall(post, { skipped: skipped.has(sourceKey(post)), now }) ?? [])
          .filter((call) => call.accountIds.includes(id))
          .sort((a, b) => b.source.source_at.localeCompare(a.source.source_at))
      : []

  useDeepLink(posts.status === "ready" && limits.status !== "loading", (sheet) => {
    if (sheet === "limits") setEditingLimits(true)
    if (sheet === "review") setReview(calls[0] ?? null)
    if (sheet === "sale") {
      const position = heldPositions(account).find((p) => sellable(p).length > 0)
      const lot = position && sellable(position)[0]
      if (position && lot) setSale(saleTarget(position, lot))
    }
  })

  /** Something may have changed in the engine: read the account, its posts, its limits, its state and its balance history again. */
  const changed = () => {
    onRefresh()
    posts.retry()
    limits.retry()
    status.retry()
    setVersion((v) => v + 1)
  }
  const control = useAccountControl(account, status, changed)

  const saleTarget = (position: Position, lot: Position["lots"][number]): LotSaleTarget => ({
    accountId: id,
    environment: account.environment,
    symbol: position.symbol,
    lot,
    guruName: guru,
    currentPrice: position.current_price,
  })

  return (
    <div className={styles.page}>
      <div className={styles.layout} data-waiting={calls.length > 0 || undefined}>
        <section className={`${frame.panel} ${styles.main}`} aria-label={id}>
          <AccountHeader account={account} guru={guru} control={control} canEditLimits={canEditLimits} onEditLimits={() => setEditingLimits(true)} />
          <div className={styles.mainScroll}>
            <div className={styles.messages}>
              <ControlNotes control={control} saved={limitsSaved} />
              <AccountNotices account={account} status={copyingStatus} onResolved={changed} />
            </div>
            <BalanceHero account={account} version={version} onRefresh={changed} />
            <Figures account={account} />
            <Holdings account={account} onRefresh={onRefresh} onSell={(position, lot) => setSale(saleTarget(position, lot))} />
          </div>
        </section>
        <aside className={`${frame.panel} ${styles.side}`} aria-label="Calls and limits">
          <WaitingCalls calls={calls} accountId={id} canCopy={copyingStatus?.state === "running" || copyingStatus?.state === "degraded"} now={now} onCopy={setReview} />
          <LatestPosts accountId={id} posts={posts} calls={calls} now={now} skipped={skipped.has} />
          <LimitMeters account={account} limits={limits} onOpenConnections={onOpenConnections} />
        </aside>
      </div>
      {review && (
        <ManualReviewSheet
          source={review.source}
          call={review}
          accounts={accounts}
          guruName={guru}
          now={now}
          onClose={() => {
            setReview(null)
            changed()
          }}
        />
      )}
      {sale && (
        <LotSaleSheet
          target={sale}
          onClose={() => {
            setSale(null)
            changed()
          }}
        />
      )}
      {editingLimits && (
        <LimitsSheet
          accountId={id}
          onClose={(saved) => {
            setEditingLimits(false)
            if (saved) {
              setLimitsSaved(true)
              changed()
            }
          }}
        />
      )}
    </div>
  )
}
