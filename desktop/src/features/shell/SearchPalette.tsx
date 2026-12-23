import { type ReactNode, useEffect } from "react"
import type { Icon } from "@/lib/icon"
import { MonitorIcon } from "@/components/icons/MonitorIcon"
import { Moon02Icon } from "@/components/icons/Moon02Icon"
import { PauseIcon } from "@/components/icons/PauseIcon"
import { PlayIcon } from "@/components/icons/PlayIcon"
import { Plug01Icon } from "@/components/icons/Plug01Icon"
import { SkipForwardIcon } from "@/components/icons/SkipForwardIcon"
import { SparklesIcon } from "@/components/icons/SparklesIcon"
import { Sun01Icon } from "@/components/icons/Sun01Icon"
import type { AccountOverview, Theme } from "../../../shared/contract"
import { ASSISTANT_EVENT, ASSISTANT_SHORTCUT, COPYING_SHORTCUT, shortcutOf } from "../../../shared/shortcuts"
import { CommandPalette, type CommandItem } from "@/components/arc/command-palette/command-palette"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { useToastStack } from "@/components/arc/toast-stack/toast-stack"
import { AccountTile, GuruFace } from "@/components/desk/Faces"
import { Glyph } from "@/components/desk/Glyph"
import { UNDO_MS, skipCalls, sourceKey, unskipCalls } from "@/features/account/skipped-calls"
import { useCalls } from "@/features/activity/calls-store"
import { SymbolMark } from "@/features/stock/TickerLink"
import { ago } from "@/lib/format"
import { NAV_SCREEN_IDS, type ScreenId, href, navigate } from "./route"
import { SCREENS } from "./screens"
import styles from "./search-palette.module.css"

interface Props {
  live: AccountOverview[]
  old: AccountOverview[]
}

const CALLS = 20

const THEME_ACTIONS = [
  { theme: "dark", label: "Dark", icon: Moon02Icon },
  { theme: "light", label: "Light", icon: Sun01Icon },
  { theme: "system", label: "System", icon: MonitorIcon },
] as const satisfies { theme: Theme; label: string; icon: unknown }[]

const SCREEN_ENTRIES: { title: string; icon: Icon; route: [ScreenId, string?] }[] = [
  ...NAV_SCREEN_IDS.map((id) => ({ title: SCREENS[id].title, icon: SCREENS[id].icon, route: [id] as [ScreenId] })),
  { title: "Connections", icon: Plug01Icon, route: ["settings", "connections"] },
]

/** One result: what the palette shows, and what pressing it does. */
type Entry = { item: CommandItem; run: () => void }

const icon = (Mark: Icon): ReactNode => <Mark width={16} height={16} aria-hidden="true" />

/** ⌘K opens the search, from anywhere. Pressed again while it is open, it only returns focus to the field. */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.defaultPrevented) {
        event.preventDefault()
        open()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open])
}

/** The search over screens, accounts, gurus, stocks and the latest calls, with the actions the window's buttons have. */
export function SearchPalette({ open, onOpenChange, ...data }: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Search" className={styles.search}>
        <SearchResults {...data} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function SearchResults({ live, old, close }: Props & { close: () => void }) {
  const { posts, rows, waiting, gurus, nameOf, now, status } = useCalls()
  const { toast } = useToastStack()
  const state = status?.state ?? null
  const copying = state === "running" || state === "degraded"

  const go = (screen: Parameters<typeof navigate>[0], id?: string) => () => navigate(screen, id)
  const startCopying = () => void window.copytrading.act.startCopying()
  const setTheme = (theme: Theme) => void window.copytrading.act.setTheme({ theme })

  // The confirmations are main's own, the same ones the window's buttons show.
  const entries: Entry[] = []
  if (state !== null && !copying && state !== "pausing" && state !== "starting")
    entries.push({ item: { id: "action:start", group: "Actions", label: "Start copying", icon: icon(PlayIcon), shortcut: COPYING_SHORTCUT.label }, run: startCopying })
  if (state === null || copying) entries.push({ item: { id: "action:pause", group: "Actions", label: "Pause all", icon: icon(PauseIcon), shortcut: COPYING_SHORTCUT.label }, run: () => void window.copytrading.act.pauseTrading() })
  if (waiting.length > 0)
    entries.push({
      item: { id: "action:skip", group: "Actions", label: "Skip all waiting calls", description: `${waiting.length} waiting`, icon: icon(SkipForwardIcon) },
      run: () => {
        const ids = waiting.map((row) => sourceKey(row.post))
        skipCalls(ids)
        toast({ type: "info", title: ids.length === 1 ? "Call skipped" : `${ids.length} calls skipped`, duration: UNDO_MS, action: { label: "Undo", onClick: () => unskipCalls(ids) } })
      },
    })
  entries.push({
    item: { id: "screen:assistant", group: "Go to", label: "Assistant", icon: icon(SparklesIcon), shortcut: `⌘${ASSISTANT_SHORTCUT.toUpperCase()}` },
    run: () => window.dispatchEvent(new CustomEvent(ASSISTANT_EVENT)),
  })
  // Getting Started stays here after the icon strip drops it, and Connections is Settings' first page.
  for (const { title, icon: Mark, route } of SCREEN_ENTRIES) entries.push({ item: { id: `screen:${title}`, group: "Go to", label: title, icon: icon(Mark), shortcut: shortcutOf(href(...route)) }, run: go(...route) })
  // The theme is set rarely, so its three choices sit after the screens rather than above everything.
  for (const { theme, label, icon: Mark } of THEME_ACTIONS) entries.push({ item: { id: `action:theme:${theme}`, group: "Theme", label: `${label} theme`, icon: icon(Mark) }, run: () => setTheme(theme) })

  for (const a of [...live, ...old.map((account) => ({ ...account, old: true }))])
    entries.push({ item: { id: `account:${a.account_id}`, group: "Accounts", label: a.account_id, description: "old" in a ? "Old record" : undefined, icon: <AccountTile id={a.account_id} accounts={live} size={18} /> }, run: go("accounts", a.account_id) })
  for (const g of gurus) entries.push({ item: { id: `guru:${g.id}`, group: "Gurus", label: g.name, icon: <GuruFace name={g.name} size={18} /> }, run: go("gurus", g.id) })
  // Every stock held or named in a recent call opens its page.
  const recent = rows?.slice(0, CALLS) ?? []
  const symbols = [...live.flatMap((a) => a.positions.map((p) => p.symbol)), ...recent.flatMap((row) => (row.symbol ? [row.symbol] : []))]
  for (const symbol of new Set(symbols.map((s) => s.toUpperCase())))
    entries.push({ item: { id: `stock:${symbol}`, group: "Stocks", label: symbol, icon: <SymbolMark symbol={symbol} size={18} /> }, run: go("stock", symbol) })
  for (const row of recent)
    entries.push({
      item: {
        id: `call:${row.id}`,
        group: "Calls",
        label: row.title,
        description: [row.said || "A picture", ago(row.post.source_at, now)].join(", "),
        keywords: [nameOf(row.guruId), String(row.id)],
        icon: row.symbol ? <SymbolMark symbol={row.symbol} size={18} /> : <Glyph name="talk" />,
      },
      run: go("activity", String(row.id)),
    })

  return (
    <div className={styles.results}>
      <CommandPalette
        items={entries.map((entry) => entry.item)}
        placeholder="Search accounts, gurus, stocks and calls"
        autoFocus
        onClose={close}
        onSelect={(item) => {
          close()
          entries.find((entry) => entry.item.id === item.id)?.run()
        }}
      />
      {/* The calls load after the rest, so their state sits under the results rather than inside them. */}
      {posts.status === "loading" && <Skeleton label="Loading calls" lines={2} />}
      {posts.status === "error" && (
        <p className={styles.note}>
          Calls did not load.{" "}
          <button type="button" onClick={posts.retry}>
            Try again
          </button>
        </p>
      )}
    </div>
  )
}
