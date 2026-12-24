import { useMemo, useState } from "react"
import type { AccountOverviewPage } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { Nothing } from "@/components/desk/Nothing"
import desk from "@/components/desk/desk.module.css"
import page from "@/features/account/account.module.css"
import { accountCopying, badgeTone, COPYING_TITLE } from "@/features/account/copying"
import { CallLines } from "@/features/activity/CallLines"
import { useCalls } from "@/features/activity/calls-store"
import { OlderCalls } from "@/features/activity/OlderCalls"
import { RegionNote } from "@/features/account/RegionNote"
import { navigate } from "@/features/shell/route"
import { readClock } from "@/lib/clock"
import { type Loaded, useResult } from "@/lib/use-result"
import { GuruFacts } from "./GuruFacts"
import { GuruHeader } from "./GuruHeader"
import { GuruMade } from "./GuruMade"
import { type Guru, guruHoldings } from "./model"

/** One guru's page: whether they are copied, what sales on their calls made, the figures on one line, then their calls. */
export function GuruPage({ guru, accounts, setUpAccountIds }: { guru: Guru; accounts: Loaded<AccountOverviewPage>; setUpAccountIds: Set<string> }) {
  const now = readClock()
  const { posts, rows: all, status } = useCalls()
  const [chosen, setChosen] = useState(guru.accounts[0]?.id ?? "")
  // Performance is one account's: the chosen one, or the first when the choice left the setup.
  const accountId = guru.accounts.some((a) => a.id === chosen) ? chosen : (guru.accounts[0]?.id ?? "")
  const performance = useResult(() => window.copytrading.read.getGuruPerformance({ account_id: accountId, guru_id: guru.id }), `performance:${guru.id}:${accountId}`, 60_000)

  const calls = useMemo(() => all?.filter((row) => row.guruId === guru.id) ?? null, [all, guru.id])
  // What is held in the chosen account only, as every other figure here: real and paper money are never added together.
  const holdings = accounts.status === "ready" ? guruHoldings(guru.id, accounts.data.items, new Set(setUpAccountIds.has(accountId) ? [accountId] : [])) : undefined

  const account = accounts.status === "ready" ? accounts.data.items.find((a) => a.account_id === accountId) : undefined
  const state = account ? accountCopying(account, status) : null
  const copying = state && { title: COPYING_TITLE[state.word], tone: badgeTone(state), detail: state.detail }

  return (
    <>
      <GuruHeader guru={guru} accountId={accountId} onAccountChange={setChosen} copying={copying} live={account?.environment === "live"} />
      <div className={desk.scroll}>
        {accountId && <GuruMade performance={performance} now={now} />}
        <GuruFacts performance={performance.status === "ready" ? performance.data : null} holdings={holdings} accountId={accountId} />
        {posts.status === "error" && (
          <div className={page.messages}>
            <RegionNote title="Calls did not load" message={posts.error} onRetry={posts.retry} />
          </div>
        )}
        {calls?.length === 0 && (
          <Nothing
            title="No calls yet"
            description={`Calls from ${guru.name} show up here as they come in.`}
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate("settings", "connections")}>
                Open Connections
              </Button>
            }
          />
        )}
        {calls && calls.length > 0 && <CallLines rows={calls} account={null} list={guru.id} />}
        <OlderCalls />
      </div>
    </>
  )
}
