import { type ReactNode, useCallback, useState } from "react"
import type { AccountOverview, AccountOverviewPage, TradingConfiguration } from "../../../shared/contract"
import { CallPane, PANE } from "@/features/activity/CallPane"
import { useCalls } from "@/features/activity/calls-store"
import { AssistantDock } from "@/features/assistant/AssistantDock"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { derive } from "@/features/connections/derive"
import { useSetup } from "@/features/connections/setup-store"
import type { Loaded } from "@/lib/use-result"
import { CopyingBanner } from "./CopyingBanner"
import frame from "./frame.module.css"
import { Rail } from "./Rail"
import type { Route, ScreenId } from "./route"
import { SearchPalette, useSearchShortcut } from "./SearchPalette"
import { SideList } from "./SideList"
import { useTabs } from "./tabs"
import { TopStrip } from "./TopStrip"
import type { CopyingStatus } from "./use-copying-status"

interface Props {
  route: Route
  accounts: Loaded<AccountOverviewPage> & { retry: () => void }
  live: AccountOverview[]
  old: AccountOverview[]
  setup: TradingConfiguration | null | undefined
  selectedAccountId: string | null
  copying: CopyingStatus
  children: ReactNode
}

/** Pages with their own head, scrolling and lines; the others are one page that scrolls. */
const OWN: ScreenId[] = ["accounts", "activity", "gurus", "stock", "settings"]
/** Pages about the app itself: no call belongs beside them. */
const ALONE: ScreenId[] = ["settings", "getting-started"]

const WIDTH_KEY = "copytrading.paneWidth"
const savedWidth = () => {
  const width = Number(localStorage.getItem(WIDTH_KEY))
  return width >= PANE.least && width <= PANE.most ? width : null
}

/** The window: a strip of tabs, the icons, the list, the page, and beside it the call or the Assistant. */
export function AppFrame({ route, accounts, live, old, setup, selectedAccountId, copying, children }: Props) {
  const [searching, setSearching] = useState(false)
  const search = useCallback(() => setSearching(true), [])
  useSearchShortcut(search)
  const tabs = useTabs(route)
  const { selected, pane, setPane } = useCalls()
  const assistant = useAssistantPanel()
  const [side, setSide] = useState(true)
  const [chosen, setWidth] = useState(savedWidth)
  // Its own width where the owner set one, else the usual, a little less in a small window.
  const width = chosen ?? (window.innerWidth <= 1280 ? 352 : PANE.usual)
  const resize = useCallback((next: number | null) => {
    setWidth(next)
    if (next === null) localStorage.removeItem(WIDTH_KEY)
    else localStorage.setItem(WIDTH_KEY, String(next))
  }, [])

  // Getting Started stays in the strip until every step of its checklist is done, which includes copying started once.
  const progress = derive(useSetup())
  const alone = ALONE.includes(route.screen)
  // Getting Started is one list by itself; in Settings the list is the way around, so it is always shown.
  const canHide = !alone
  const showSide = route.screen === "settings" || (side && !alone)
  // Opening the call takes the Assistant's place, and the other way round: one thing beside the page at a time.
  const showCall = pane && !assistant.open
  const toggleCall = () => {
    assistant.setOpen(false)
    setPane(!showCall)
  }

  return (
    <div className={frame.app}>
      <TopStrip route={route} tabs={tabs} live={live} copying={copying} side={canHide ? { open: side, toggle: () => setSide(!side) } : null} pane={alone || !selected ? null : { open: showCall, toggle: toggleCall }} />
      <div className={frame.body}>
        <Rail route={route} settingUp={progress !== null && progress.progress.next !== null} onSearch={search} />
        {showSide && <SideList route={route} accounts={accounts} live={live} selectedAccountId={selectedAccountId} />}
        <div className={frame.middle}>
          {/* An account's page has Start copying in its own head, for the same saved setup: one button, not two. */}
          <CopyingBanner status={copying.status} hasSetup={Boolean(setup)} pageStarts={route.screen === "accounts" && accounts.status === "ready" && accounts.data.items.length > 0} onChanged={copying.reload} />
          <main className={frame.main} data-plain={OWN.includes(route.screen) ? undefined : ""}>
            {children}
          </main>
        </div>
        {showCall && !alone && <CallPane width={width} onWidth={resize} />}
        <AssistantDock />
      </div>
      <SearchPalette open={searching} onOpenChange={setSearching} live={live} old={old} />
    </div>
  )
}
