import { useState } from "react"
import type { AccountOverview, Position } from "../../../shared/contract"
import desk from "@/components/desk/desk.module.css"
import { useCalls } from "@/features/activity/calls-store"
import { LatestCalls } from "@/features/activity/LatestCalls"
import { useResult } from "@/lib/use-result"
import styles from "./account.module.css"
import { AccountHeader } from "./AccountHeader"
import { ControlNotes, useAccountControl } from "./AccountControl"
import { AccountNotices } from "./AccountNotices"
import { BalanceHero } from "./balance-panel/BalanceHero"
import { useDeepLink } from "./deep-link"
import { Figures } from "./Figures"
import { Holdings, sellable } from "./Holdings"
import { LimitsSheet } from "./LimitsSheet"
import { type LotSaleTarget, LotSaleSheet } from "./LotSaleSheet"
import { heldPositions } from "./model"
import { RegionNote } from "./RegionNote"

/** The account page: the balance with its trades on the line, what it is made of, and what it holds. Its calls are in the pane beside it. */
export function AccountPage({ account, accounts }: { account: AccountOverview; accounts: AccountOverview[] }) {
  const id = account.account_id
  const { rows, waiting, select, setPane, changed: readPosts } = useCalls()
  const limits = useResult(() => window.copytrading.read.getLimits({ account_id: id }), id, 15_000)
  const status = useResult(() => window.copytrading.read.getStatus(), id, 5000)
  const [sale, setSale] = useState<LotSaleTarget | null>(null)
  const [editingLimits, setEditingLimits] = useState(false)
  const [limitsSaved, setLimitsSaved] = useState(false)
  const [version, setVersion] = useState(0)
  const set = limits.status === "ready" ? limits.data : null

  const saleTarget = (position: Position, lot: Position["lots"][number]): LotSaleTarget => ({
    accountId: id,
    environment: account.environment,
    symbol: position.symbol,
    lot,
    guruName: set?.guru ?? null,
    currentPrice: position.current_price,
  })

  useDeepLink(rows !== null && limits.status !== "loading", (sheet) => {
    if (sheet === "limits") setEditingLimits(true)
    if (sheet === "review") {
      select(waiting.find((row) => row.call?.accountIds.includes(id))?.id ?? null)
      setPane(true)
    }
    if (sheet === "sale") {
      const position = heldPositions(account).find((p) => sellable(p).length > 0)
      const lot = position && sellable(position)[0]
      if (position && lot) setSale(saleTarget(position, lot))
    }
  })

  /** Something may have changed in the engine: read the account, the posts, its limits, its state and its balance history again. */
  const changed = () => {
    readPosts()
    limits.retry()
    status.retry()
    setVersion((v) => v + 1)
  }
  const control = useAccountControl(account, status, changed)

  return (
    <>
      <AccountHeader account={account} accounts={accounts} guru={set?.guru ?? null} control={control} canEditLimits={set !== null} onEditLimits={() => setEditingLimits(true)} />
      <div className={desk.scroll}>
        <div className={styles.messages}>
          <ControlNotes control={control} saved={limitsSaved} />
          <AccountNotices account={account} status={status.status === "ready" ? status.data : null} onResolved={changed} />
          {limits.status === "error" && <RegionNote title="Limits did not load" message={limits.error} onRetry={limits.retry} />}
        </div>
        <BalanceHero account={account} version={version} onRefresh={changed} />
        <Figures account={account} limits={set} />
        <Holdings account={account} onSell={(position, lot) => setSale(saleTarget(position, lot))} />
        <LatestCalls account={id} />
      </div>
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
    </>
  )
}
