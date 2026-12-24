import type { ReactNode } from "react"
import type { AccountOverview, AccountOverviewPage } from "../../../shared/contract"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { AccountTile, GuruFace } from "@/components/desk/Faces"
import desk from "@/components/desk/desk.module.css"
import { Glyph } from "@/components/desk/Glyph"
import { heldPositions } from "@/features/account/model"
import { sortHoldings } from "@/features/account/holdings-sort"
import { useCalls } from "@/features/activity/calls-store"
import { liveRow } from "@/features/live/live"
import { useLivePrices } from "@/features/live/use-live-prices"
import { useSettingsPages } from "@/features/settings/SettingsScreen"
import { accountOfHash, stockHref } from "@/features/stock/stock-link"
import { SymbolMark } from "@/features/stock/TickerLink"
import { signedPercent } from "@/lib/format"
import type { Loaded } from "@/lib/use-result"
import frame from "./frame.module.css"
import { type Route, href, navigate } from "./route"

const whole = (value: string) => Number(value).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

function Item({ to, on, mark, name, end }: { to: string; on: boolean; mark: ReactNode; name: string; end?: ReactNode }) {
  return (
    <a href={to} className={frame.item} aria-current={on ? "page" : undefined} title={name}>
      {mark}
      <span className={frame.name}>{name}</span>
      {end}
    </a>
  )
}

/** Beside an account or a stock: the accounts with what each is worth, and what the open one holds. */
function Accounts({ route, accounts, live, accountId }: { route: Route; accounts: Loaded<AccountOverviewPage> & { retry: () => void }; live: AccountOverview[]; accountId: string | null }) {
  const open = live.find((a) => a.account_id === accountId) ?? live[0]
  const held = open ? sortHoldings(heldPositions(open), "value") : []
  const prices = useLivePrices(open?.account_id ?? "", held.map((p) => p.symbol))
  return (
    <>
      <h2>Accounts</h2>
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
        <Item
          key={a.account_id}
          to={href("accounts", a.account_id)}
          on={route.screen === "accounts" && open === a}
          mark={<AccountTile id={a.account_id} accounts={live} size={18} />}
          name={a.account_id}
          end={a.balance && <small>{whole(a.balance.equity)}</small>}
        />
      ))}
      <button type="button" className={`${desk.raised} ${frame.add}`} onClick={() => navigate("settings", "connections")}>
        <Glyph name="plus" />
        Add an account
      </button>
      {open && held.length > 0 && (
        <>
          <h3 title={open.account_id}>{`${open.account_id} holds`}</h3>
          {held.map((p) => {
            const gain = liveRow(p, prices[p.symbol] ?? null).gainFraction
            return (
              <Item
                key={p.symbol}
                to={stockHref(p.symbol, open.account_id)}
                on={route.screen === "stock" && route.id === p.symbol}
                mark={<SymbolMark symbol={p.symbol} size={18} />}
                name={p.symbol}
                end={gain !== null && <small data-direction={Math.abs(gain) < 0.00005 ? undefined : gain < 0 ? "down" : "up"}>{signedPercent(gain, 2)}</small>}
              />
            )
          })}
        </>
      )}
    </>
  )
}

/** Beside the calls: whose accounts and which guru to show. */
function CallFilters({ live }: { live: AccountOverview[] }) {
  const { filter, setFilter, gurus } = useCalls()
  const pick = (on: boolean, mark: ReactNode, name: string, choose: () => void) => (
    <button key={name} type="button" className={frame.item} aria-pressed={on} title={name} onClick={choose}>
      {mark}
      <span className={frame.name}>{name}</span>
    </button>
  )
  return (
    <>
      <h2>Calls</h2>
      {pick(filter.account === null, <Glyph name="all" />, "All accounts", () => setFilter({ ...filter, account: null }))}
      {live.map((a) => pick(filter.account === a.account_id, <AccountTile id={a.account_id} accounts={live} size={18} />, a.account_id, () => setFilter({ ...filter, account: a.account_id })))}
      {gurus.length > 0 && <h3>Gurus</h3>}
      {/* A guru pressed again lets the others back in. */}
      {gurus.map((g) => pick(filter.guru === g.id, <GuruFace name={g.name} size={18} />, g.name, () => setFilter({ ...filter, guru: filter.guru === g.id ? null : g.id })))}
    </>
  )
}

function Gurus({ route }: { route: Route }) {
  const { gurus } = useCalls()
  return (
    <>
      <h2>Gurus</h2>
      {gurus.length > 1 && <Item to={href("gurus")} on={route.id === null} mark={<Glyph name="all" />} name="All gurus" />}
      {gurus.map((g) => (
        <Item key={g.id} to={href("gurus", g.id)} on={route.id === g.id || (route.id === null && gurus.length === 1)} mark={<GuruFace name={g.name} size={18} />} name={g.name} />
      ))}
    </>
  )
}

function Settings({ route }: { route: Route }) {
  return (
    <>
      <h2>Settings</h2>
      {useSettingsPages(route.id).map(({ id, label, icon: Mark, open, waits }) => (
        <Item key={id} to={href("settings", id)} on={open} mark={<Mark width={18} height={18} aria-hidden="true" />} name={label} end={waits && <em role="img" aria-label="Something waits here" />} />
      ))}
    </>
  )
}

/** The list between the icons and the page: what the page can be about. In Settings it is the only way between the pages, so it stays in a small window. */
export function SideList({ route, accounts, live, selectedAccountId }: { route: Route; accounts: Loaded<AccountOverviewPage> & { retry: () => void }; live: AccountOverview[]; selectedAccountId: string | null }) {
  return (
    <aside className={frame.side} aria-label="List" data-list={route.screen} data-keep={route.screen === "settings" || undefined}>
      {route.screen === "activity" ? <CallFilters live={live} /> : route.screen === "settings" ? <Settings route={route} /> : route.screen === "gurus" ? <Gurus route={route} /> : <Accounts route={route} accounts={accounts} live={live} accountId={selectedAccountId ?? accountOfHash(window.location.hash)} />}
    </aside>
  )
}
