import { type ReactNode, useCallback, useState } from "react"
import { BankIcon } from "@/components/icons/BankIcon"
import { Search01Icon } from "@/components/icons/Search01Icon"
import { TrendingUpIcon } from "@/components/icons/TrendingUpIcon"
import type { AccountOverview, AccountOverviewPage, EngineState, TradingConfiguration } from "../../../shared/contract"
import { SidebarRail, useSidebarRail, type RailEntry, type RailSection } from "@/components/arc/blocks/sidebar-rail/sidebar-rail"
import { USD_WHOLE_OPTIONS } from "@/features/account/balance-panel/format"
import { AssistantFrame } from "@/features/assistant/AssistantFrame"
import { derive } from "@/features/connections/derive"
import { useSetup } from "@/features/connections/setup-store"
import { usePendingRequests } from "@/features/settings/use-pending-requests"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { type Loaded } from "@/lib/use-result"
import { AppHeader } from "./AppHeader"
import { CopyingBanner } from "./CopyingBanner"
import { PauseAll } from "./PauseAll"
import frame from "./frame.module.css"
import { type Route, type ScreenId, href } from "./route"
import { SearchPalette, useSearchShortcut } from "./SearchPalette"
import { SCREENS } from "./screens"
import { useCopyingStatus } from "./use-copying-status"

interface Props {
  route: Route
  accounts: Loaded<AccountOverviewPage> & { retry: () => void }
  live: AccountOverview[]
  old: AccountOverview[]
  setup: TradingConfiguration | null | undefined
  selectedAccountId: string | null
  engine: EngineState
  children: ReactNode
}

/** Below this width the rail folds to icons when the Assistant opens, so the page keeps its room. */
const ROOMY = 1280

const USD_WHOLE = new Intl.NumberFormat("en-US", USD_WHOLE_OPTIONS)

const screenEntry = (id: ScreenId): RailEntry => ({ id, label: SCREENS[id].title, href: href(id), icon: SCREENS[id].icon })

/** The live accounts with their balances, in place of the list while it loads, fails or is empty. */
function accountsSection(accounts: Props["accounts"], live: AccountOverview[], onAccounts: boolean): RailSection {
  const section: RailSection = { id: "accounts", heading: "Accounts", items: [] }
  if (accounts.status === "loading") return { ...section, note: <Skeleton label="Loading accounts" /> }
  if (accounts.status === "error") {
    return {
      ...section,
      // On the Accounts screen the page says what failed, with Try again; elsewhere the sidebar is the only place to retry.
      note: onAccounts ? (
        <span title={accounts.error}>Not loaded</span>
      ) : (
        <span title={accounts.error}>
          Not loaded.{" "}
          <button type="button" onClick={accounts.retry}>
            Try again
          </button>
        </span>
      ),
    }
  }
  if (live.length === 0) return { ...section, note: "No accounts yet." }
  return {
    ...section,
    items: live.map((account) => ({
      id: `account:${account.account_id}`,
      label: account.account_id,
      href: href("accounts", account.account_id),
      icon: BankIcon,
      value: account.balance ? USD_WHOLE.format(Number(account.balance.equity)) : undefined,
    })),
  }
}

type Copying = Pick<ReturnType<typeof useCopyingStatus>, "status" | "reload">

function Frame({ route, accounts, selectedAccountId, copying, hasSetup, children }: Pick<Props, "route" | "accounts" | "selectedAccountId" | "children"> & { copying: Copying; hasSetup: boolean }) {
  const { fold } = useSidebarRail()
  const makeRoom = useCallback(() => {
    if (window.innerWidth < ROOMY) fold()
  }, [fold])
  return (
    <div className={frame.inside}>
      <AssistantFrame onOpen={makeRoom}>
        <AppHeader route={route} selectedAccountId={selectedAccountId} before={<PauseAll status={copying.status} onChanged={copying.reload} />} />
        {/* An account's page has Start copying in its own header, for the same saved setup: one button, not two. */}
        <CopyingBanner status={copying.status} hasSetup={hasSetup} pageStarts={route.screen === "accounts" && accounts.status === "ready" && accounts.data.items.length > 0} onChanged={copying.reload} />
        <main className={route.screen === "accounts" ? frame.bare : frame.screen}>{children}</main>
      </AssistantFrame>
    </div>
  )
}

/** The app's frame: a rail that folds to icons beside the page, with search above the nav and the copying status below it. */
export function AppFrame({ children, ...props }: Props) {
  const { route, accounts, live, old, setup, selectedAccountId, engine } = props
  const [searching, setSearching] = useState(false)
  useSearchShortcut(useCallback(() => setSearching(true), []))
  const copying = useCopyingStatus(engine, live)

  // Settings, with Getting Started above it until setup is complete: every step of its checklist done, which includes
  // copying started once (the setup saved). It stays while its own page is open, and #/getting-started and ⌘K reach it after.
  const progress = derive(useSetup())
  const settingUp = progress !== null && progress.progress.next !== null
  // Agent requests waiting for approval are answered in Settings, so its row carries their count.
  const requests = usePendingRequests()
  const footer = (settingUp || route.screen === "getting-started" ? (["getting-started", "settings"] as const) : (["settings"] as const))
    .map(screenEntry)
    .map((entry) => (entry.id === "settings" && requests > 0 ? { ...entry, value: String(requests) } : entry))

  const sections: RailSection[] = [
    { id: "search", items: [{ id: "search", label: "Search", icon: Search01Icon, value: "⌘K", onSelect: () => setSearching(true) }] },
    accountsSection(accounts, live, route.screen === "accounts"),
    { id: "screens", items: [screenEntry("gurus"), screenEntry("activity")] },
  ]
  const active = route.screen === "accounts" ? (selectedAccountId ? `account:${selectedAccountId}` : null) : route.screen

  return (
    <>
      <div className={frame.frame}>
        <SidebarRail
          label="Main"
          brand={{ name: "CopyTrading", mark: <TrendingUpIcon width={16} height={16} /> }}
          sections={sections}
          footer={footer}
          active={active}
          status={copying.rail}
        >
          <Frame route={route} accounts={accounts} selectedAccountId={selectedAccountId} copying={copying} hasSetup={Boolean(setup)}>
            {children}
          </Frame>
        </SidebarRail>
      </div>
      <SearchPalette open={searching} onOpenChange={setSearching} live={live} old={old} setup={setup} />
    </>
  )
}
