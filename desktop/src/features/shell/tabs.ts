import { useEffect, useState } from "react"
import { type Route, href } from "./route"

// The tabs over the page. A tab is a place: Accounts, Calls, one stock, Settings. Going somewhere switches to its tab or opens one,
// and a tab remembers where in it you were (which account, which settings page).

export interface Tab {
  key: string
  hash: string
}

export const tabKey = (route: Route) => (route.screen === "stock" ? `stock:${route.id}` : route.screen)

export const START: Tab[] = [
  { key: "accounts", hash: href("accounts") },
  { key: "activity", hash: href("activity") },
]

/** The tabs once `key` is open at `hash`: its own tab moved there, or a new one at the end. The same list when nothing changed. */
export function openTab(tabs: Tab[], key: string, hash: string): Tab[] {
  const at = tabs.findIndex((t) => t.key === key)
  if (at < 0) return [...tabs, { key, hash }]
  return tabs[at]!.hash === hash ? tabs : tabs.map((t, i) => (i === at ? { key, hash } : t))
}

/** The tabs without `key`, and where to go when it was the open one: the tab after it, else the one before. The last tab stays. */
export function closeTab(tabs: Tab[], key: string, open: string): { tabs: Tab[]; go: string | null } {
  const at = tabs.findIndex((t) => t.key === key)
  if (at < 0 || tabs.length === 1) return { tabs, go: null }
  const rest = tabs.filter((t) => t.key !== key)
  return { tabs: rest, go: key === open ? rest[Math.min(at, rest.length - 1)]!.hash : null }
}

/** The tab `step` places along from the open one, round the ends. */
export const stepTab = (tabs: Tab[], open: string, step: number) => tabs[(tabs.findIndex((t) => t.key === open) + step + tabs.length) % tabs.length]!

export function useTabs(route: Route) {
  const [tabs, setTabs] = useState(START)
  const open = tabKey(route)
  // One call opened by its own link is in the pane, not in the address, so its tab is the list.
  const hash = open === "activity" ? href("activity") : window.location.hash || href("accounts")
  useEffect(() => setTabs((t) => openTab(t, open, hash)), [open, hash])
  const go = (to: string) => {
    window.location.hash = to
  }
  return {
    tabs,
    open,
    go,
    step: (by: number) => go(stepTab(tabs, open, by).hash),
    close: (key: string) => {
      const next = closeTab(tabs, key, open)
      setTabs(next.tabs)
      if (next.go) go(next.go)
    },
  }
}
