import { useState } from "react"
import type { AccountOverview } from "../../../shared/contract"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { BrandMark } from "@/components/desk/CallMark"
import desk from "@/components/desk/desk.module.css"
import { Glyph, type GlyphName } from "@/components/desk/Glyph"
import { IconButton } from "@/components/desk/IconButton"
import { SymbolMark } from "@/features/stock/TickerLink"
import frame from "./frame.module.css"
import { type Route, type ScreenId, parseHash } from "./route"
import { SCREENS } from "./screens"
import type { Tab, useTabs } from "./tabs"
import type { CopyingStatus } from "./use-copying-status"

const ICON: Record<Exclude<ScreenId, "stock">, GlyphName> = { accounts: "wallet", activity: "calls", gurus: "people", settings: "gear", "getting-started": "flag" }

/** A tab says where it is: the account's name, the stock's ticker, else the page's. */
function Face({ tab, live }: { tab: Tab; live: AccountOverview[] }) {
  const { screen, id } = parseHash(tab.hash)
  if (screen === "stock") {
    return (
      <>
        <SymbolMark symbol={id ?? "?"} size={16} />
        <span>{id}</span>
      </>
    )
  }
  return (
    <>
      <Glyph name={ICON[screen]} />
      <span>{screen === "accounts" ? (id ?? live[0]?.account_id ?? SCREENS.accounts.title) : SCREENS[screen].title}</span>
    </>
  )
}

/** Whether copying runs, and the button that changes it: Copying pauses every account, Paused starts copying. Main asks first either way. */
function CopyingButton({ copying }: { copying: CopyingStatus }) {
  const [pending, setPending] = useState(false)
  const state = copying.status?.state
  const [on, off] = [state === "running" || state === "degraded", state === "paused" || state === "failed"]
  async function press() {
    setPending(true)
    const { act } = window.copytrading
    // Why a start failed is said by main, in the same dialog the menu bar uses.
    await (on ? act.pauseTrading() : act.startCopying())
    setPending(false)
    copying.reload()
  }
  return (
    <Tooltip content={[copying.title ?? copying.note, on ? "Press to pause every account." : off ? "Press to start copying." : null].filter(Boolean).join(" ")} side="bottom">
      <button type="button" className={`${desk.raised} ${frame.copying}`} disabled={pending || (!on && !off)} aria-busy={pending} onClick={() => void press()}>
        {copying.dot}
        <span role="status">{copying.text}</span>
      </button>
    </Tooltip>
  )
}

/** The strip over the window: show or hide the list, the open tabs, whether copying runs, and show or hide the pane. */
export function TopStrip({ route, tabs, live, copying, side, pane }: { route: Route; tabs: ReturnType<typeof useTabs>; live: AccountOverview[]; copying: CopyingStatus; side: { open: boolean; toggle: () => void } | null; pane: { open: boolean; toggle: () => void } | null }) {
  return (
    <header className={frame.top}>
      <span className={frame.brand}>
        <BrandMark size={24} />
      </span>
      <IconButton label={side?.open ? "Hide the list" : "Show the list"} disabled={!side} onClick={side?.toggle}>
        <Glyph name="side" />
      </IconButton>
      <IconButton label="Tab before" disabled={tabs.tabs.length < 2} onClick={() => tabs.step(-1)}>
        <Glyph name="left" />
      </IconButton>
      <IconButton label="Next tab" disabled={tabs.tabs.length < 2} onClick={() => tabs.step(1)}>
        <Glyph name="right" />
      </IconButton>
      <nav className={frame.tabs} aria-label="Tabs">
        {tabs.tabs.map((tab) => (
          <div key={tab.key} className={frame.tab} data-on={tab.key === tabs.open || undefined}>
            <button type="button" aria-current={tab.key === tabs.open ? "page" : undefined} onClick={() => tabs.go(tab.hash)}>
              <Face tab={tab.key === tabs.open && route.screen === "accounts" ? { ...tab, hash: window.location.hash || tab.hash } : tab} live={live} />
            </button>
            {tabs.tabs.length > 1 && (
              <button type="button" className={frame.shut} aria-label="Close tab" onClick={() => tabs.close(tab.key)}>
                <Glyph name="close" size={12} />
              </button>
            )}
          </div>
        ))}
      </nav>
      <span className={desk.space} />
      <CopyingButton copying={copying} />
      <IconButton label={pane?.open ? "Hide the call" : "Show the call"} side="left" disabled={!pane} onClick={pane?.toggle}>
        <Glyph name="pane" />
      </IconButton>
    </header>
  )
}
