import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import type { AccountOverview, AccountOverviewPage, TradingConfiguration } from "../../../shared/contract"
import { Glyph } from "@/components/desk/Glyph"
import { IconButton } from "@/components/desk/IconButton"
import { CallPane, PANE } from "@/features/activity/CallPane"
import { useCalls } from "@/features/activity/calls-store"
import { AssistantDock } from "@/features/assistant/AssistantDock"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { derive } from "@/features/connections/derive"
import { useSetup } from "@/features/connections/setup-store"
import type { Loaded } from "@/lib/use-result"
import { accountOfHash } from "@/features/stock/stock-link"
import { CopyingBanner } from "./CopyingBanner"
import { CopyingButton } from "./CopyingButton"
import frame from "./frame.module.css"
import { Rail } from "./Rail"
import { type Route, type ScreenId, href, parseHash } from "./route"
import { SearchPalette, useSearchShortcut } from "./SearchPalette"
import { Sidebar } from "./Sidebar"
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

/** Under this the sidebar gives its room to the page, unless it is asked for. */
const NARROW = 1100

/** The window: the sidebar, the page, and beside it the call or the Assistant. */
export function AppFrame({ route, accounts, live, old, setup, selectedAccountId, copying, children }: Props) {
  const [searching, setSearching] = useState(false)
  const search = useCallback(() => setSearching(true), [])
  useSearchShortcut(search)
  const { selected, pane } = useCalls()
  const assistant = useAssistantPanel()
  const [wide, setWide] = useState(window.innerWidth > NARROW)
  useEffect(() => {
    const room = window.matchMedia(`(min-width: ${NARROW + 1}px)`)
    const changed = () => {
      setWide(room.matches)
      setSide(null)
    }
    room.addEventListener("change", changed)
    return () => room.removeEventListener("change", changed)
  }, [])
  // What the owner last chose for this size of window; until then, what fits.
  const [side, setSide] = useState<boolean | null>(null)
  const [chosen, setWidth] = useState(savedWidth)
  // Its own width where the owner set one, else the usual, a little less in a small window.
  const width = chosen ?? (window.innerWidth <= 1280 ? PANE.least : PANE.usual)
  const resize = useCallback((next: number | null) => {
    setWidth(next)
    if (next === null) localStorage.removeItem(WIDTH_KEY)
    else localStorage.setItem(WIDTH_KEY, String(next))
  }, [])

  // Getting Started stays in the sidebar until every step of its checklist is done, which includes copying started once.
  const progress = derive(useSetup())
  const settingUp = progress !== null && progress.progress.next !== null
  // In Settings the sidebar is the way around, so it is always shown.
  const always = route.screen === "settings"
  const showSide = always || (side ?? wide)
  // The sidebar keeps the account last looked at open on the pages about something else, and Settings goes back to the page it was opened from.
  const looked = useRef<string | null>(null)
  looked.current = selectedAccountId ?? accountOfHash(window.location.hash) ?? looked.current
  const before = useRef(href("accounts"))
  // The address changes a moment before the route does, so both are asked.
  if (route.screen !== "settings" && parseHash(window.location.hash).screen !== "settings") before.current = window.location.hash || href("accounts")
  // Opening the call takes the Assistant's place, and the other way round: one thing beside the page at a time.
  const showCall = pane && selected !== null && !assistant.open && !ALONE.includes(route.screen)

  return (
    <div className={frame.app} data-narrow={!showSide || undefined}>
      <header className={frame.top}>
        <IconButton label="Back" onClick={() => window.history.back()}>
          <Glyph name="left" />
        </IconButton>
        <IconButton label="Forward" onClick={() => window.history.forward()}>
          <Glyph name="right" />
        </IconButton>
        <IconButton label={showSide ? "Hide the sidebar" : "Show the sidebar"} disabled={always} onClick={() => setSide(!showSide)}>
          <Glyph name="side" />
        </IconButton>
        {!showSide && <CopyingButton copying={copying} side="bottom" />}
      </header>
      {showSide ? (
        <Sidebar route={route} accounts={accounts} live={live} setup={setup} selectedAccountId={selectedAccountId} openAccountId={looked.current} back={before.current} copying={copying} settingUp={settingUp} onSearch={search} />
      ) : (
        <Rail route={route} settingUp={settingUp} onSearch={search} />
      )}
      <div className={frame.middle}>
        {/* An account's page has Start copying in its own head, for the same saved setup: one button, not two. */}
        <CopyingBanner status={copying.status} hasSetup={Boolean(setup)} pageStarts={route.screen === "accounts" && accounts.status === "ready" && accounts.data.items.length > 0} onChanged={copying.reload} />
        <main className={frame.main} data-plain={OWN.includes(route.screen) ? undefined : ""}>
          {children}
        </main>
      </div>
      {showCall && <CallPane width={width} onWidth={resize} />}
      <AssistantDock />
      <SearchPalette open={searching} onOpenChange={setSearching} live={live} old={old} />
    </div>
  )
}
