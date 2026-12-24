import type { ReactNode } from "react"
import type { AccountOverview, AccountOverviewPage, TradingConfiguration } from "../../../shared/contract"
import { shortcutOf } from "../../../shared/shortcuts"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { AccountTile, GuruFace } from "@/components/desk/Faces"
import desk from "@/components/desk/desk.module.css"
import { Glyph, type GlyphName } from "@/components/desk/Glyph"
import { IconButton } from "@/components/desk/IconButton"
import { sortHoldings } from "@/features/account/holdings-sort"
import { heldPositions } from "@/features/account/model"
import { useCalls } from "@/features/activity/calls-store"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { useGuruRows } from "@/features/gurus/use-gurus"
import { liveRow } from "@/features/live/live"
import { useLivePrices } from "@/features/live/use-live-prices"
import { useSettingsPages } from "@/features/settings/SettingsScreen"
import { usePendingRequests } from "@/features/settings/use-pending-requests"
import { stockHref } from "@/features/stock/stock-link"
import { SymbolMark } from "@/features/stock/TickerLink"
import { signedMoney, signedPercent } from "@/lib/format"
import type { Loaded } from "@/lib/use-result"
import { CopyingButton } from "./CopyingButton"
import frame from "./frame.module.css"
import { type Route, href, navigate } from "./route"
import type { CopyingStatus } from "./use-copying-status"

const whole = (value: string) => Number(value).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
const direction = (n: number, least: number) => (Math.abs(n) < least ? undefined : n < 0 ? "down" : "up")

function Item({ to, on, mark, name, end, inside }: { to: string; on: boolean; mark: ReactNode; name: string; end?: ReactNode; inside?: boolean }) {
  return (
    <a href={to} className={frame.item} aria-current={on ? "page" : undefined} data-inside={inside || undefined} title={name}>
      {mark}
      <span className={frame.name}>{name}</span>
      {end}
    </a>
  )
}

const Press = ({ glyph, name, keys, on, onClick }: { glyph: GlyphName; name: string; keys: string; on?: boolean; onClick: () => void }) => (
  <button type="button" className={frame.item} aria-pressed={on} onClick={onClick}>
    <Glyph name={glyph} />
    <span className={frame.name}>{name}</span>
    <kbd>{keys}</kbd>
  </button>
)

/** Each account with what it is worth, and under the one last looked at what it holds. */
function Accounts({ route, accounts, live, hereId, openId }: { route: Route; accounts: Loaded<AccountOverviewPage> & { retry: () => void }; live: AccountOverview[]; hereId: string | null; openId: string | null }) {
  const open = live.find((a) => a.account_id === openId) ?? live[0]
  const held = open ? sortHoldings(heldPositions(open), "value") : []
  const prices = useLivePrices(open?.account_id ?? "", held.map((p) => p.symbol))
  return (
    <section aria-label="Accounts">
      <h2>
        Accounts
        <IconButton label="Add an account" side="right" onClick={() => navigate("settings", "connections")}>
          <Glyph name="plus" size={14} />
        </IconButton>
      </h2>
      {accounts.status === "loading" && <Skeleton label="Loading accounts" lines={2} />}
      {accounts.status === "error" && (
        <p title={accounts.error}>
          Not loaded.{" "}
          <button type="button" className={desk.raised} onClick={accounts.retry}>
            Try again
          </button>
        </p>
      )}
      {live.map((a) => (
        <div key={a.account_id}>
          <Item to={href("accounts", a.account_id)} on={hereId === a.account_id} mark={<AccountTile id={a.account_id} accounts={live} size={18} />} name={a.account_id} end={a.balance && <small>{whole(a.balance.equity)}</small>} />
          {open === a &&
            held.map((p) => {
              const gain = liveRow(p, prices[p.symbol] ?? null).gainFraction
              return (
                <Item
                  key={p.symbol}
                  inside
                  to={stockHref(p.symbol, a.account_id)}
                  on={route.screen === "stock" && route.id === p.symbol}
                  mark={<SymbolMark symbol={p.symbol} size={18} />}
                  name={p.symbol}
                  end={gain !== null && <small data-direction={direction(gain, 0.00005)}>{signedPercent(gain, 2)}</small>}
                />
              )
            })}
        </div>
      ))}
    </section>
  )
}

/** Each guru with what sales on their calls made. */
function Gurus({ route, accounts, setUp }: { route: Route; accounts: AccountOverview[]; setUp: Set<string> }) {
  const { gurus } = useCalls()
  const { rows } = useGuruRows(gurus, accounts, setUp)
  if (gurus.length === 0) return null
  return (
    <section aria-label="Gurus">
      <h2>{gurus.length > 1 ? <a href={href("gurus")}>Gurus</a> : "Gurus"}</h2>
      {rows.map(({ guru, performance }) => {
        const made = performance && performance.closed_trades > 0 ? Number(performance.realized_usd) : null
        return (
          <Item
            key={guru.id}
            to={href("gurus", guru.id)}
            on={route.screen === "gurus" && (route.id === guru.id || (route.id === null && gurus.length === 1))}
            mark={<GuruFace name={guru.name} size={18} />}
            name={guru.name}
            end={made !== null && <small data-direction={direction(made, 0.005)}>{signedMoney(made)}</small>}
          />
        )
      })}
    </section>
  )
}

/** In Settings the sidebar is the way between its pages, and back to the page before. A call that waits still says so. */
function Settings({ route, back, waits }: { route: Route; back: string; waits: ReactNode }) {
  return (
    <section aria-label="Settings">
      <Item to={back} on={false} mark={<Glyph name="left" />} name="Back" />
      {waits}
      <h2>Settings</h2>
      {useSettingsPages(route.id).map(({ id, label, icon: Mark, open, waits }) => (
        <Item key={id} to={href("settings", id)} on={open} mark={<Mark width={16} height={16} aria-hidden="true" />} name={label} end={waits && <em role="img" aria-label="Something waits here" />} />
      ))}
    </section>
  )
}

/** The way around the window: what to look at, each account with its money and its stocks, each guru with what they made, and whether copying runs. */
export function Sidebar({ route, accounts, live, setup, selectedAccountId, openAccountId, back, copying, settingUp, onSearch }: { route: Route; accounts: Loaded<AccountOverviewPage> & { retry: () => void }; live: AccountOverview[]; setup: TradingConfiguration | null | undefined; selectedAccountId: string | null; openAccountId: string | null; back: string; copying: CopyingStatus; settingUp: boolean; onSearch: () => void }) {
  const { waiting } = useCalls()
  const assistant = useAssistantPanel()
  // Agent requests waiting for approval are answered in Settings.
  const requests = usePendingRequests()
  const calls = <Item to={href("activity")} on={route.screen === "activity"} mark={<Glyph name="calls" />} name="Calls" end={waiting.length > 0 ? <b aria-label={`${waiting.length} waiting`}>{waiting.length}</b> : <kbd>{shortcutOf(href("activity"))}</kbd>} />
  return (
    <nav className={frame.side} aria-label="Pages">
      <div className={frame.list}>
        {route.screen === "settings" ? (
          <Settings route={route} back={back} waits={waiting.length > 0 && calls} />
        ) : (
          <>
            <section aria-label="Look at">
              <Press glyph="search" name="Search" keys="⌘K" onClick={onSearch} />
              {calls}
              <Press glyph="spark" name="Assistant" keys="⌘J" on={assistant.open} onClick={assistant.toggle} />
            </section>
            <Accounts route={route} accounts={accounts} live={live} hereId={selectedAccountId} openId={openAccountId} />
            <Gurus route={route} accounts={accounts.status === "ready" ? accounts.data.items : []} setUp={new Set(setup?.accounts.map((a) => a.id))} />
          </>
        )}
      </div>
      {(settingUp || route.screen === "getting-started") && <Item to={href("getting-started")} on={route.screen === "getting-started"} mark={<Glyph name="flag" />} name="Getting Started" />}
      <footer>
        <CopyingButton copying={copying} />
        <IconButton label={requests > 0 ? `Settings, ${requests} to approve` : "Settings  ⌘,"} side="top" aria-pressed={route.screen === "settings"} onClick={() => navigate("settings")}>
          <Glyph name="gear" />
          {requests > 0 && <span className={frame.waits} />}
        </IconButton>
      </footer>
    </nav>
  )
}
