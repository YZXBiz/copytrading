import type { AccountOverview, GuruDayStats, GuruPerformance, TradingConfiguration, TradingEnvironment } from "../../../shared/contract"
import { num } from "../activity/amounts"

// The gurus a saved setup copies, and what their pages show (GuruDirectory, GuruFeed, GuruStats, GuruHoldings).

export interface Guru {
  id: string
  name: string
  /** The accounts their calls go to, once each, with whether each is paper or live. */
  accounts: { id: string; environment: TradingEnvironment | null }[]
  /** Where their sheet opens in Connections (`guru:<n>`): the setup's first route for them. */
  setupIndex: number
}

/** One entry per guru the setup routes, named by their profile and sorted by name. */
export function guruDirectory(config: TradingConfiguration | null | undefined): Guru[] {
  const byId = new Map<string, Guru>()
  for (const [index, route] of (config?.routes ?? []).entries()) {
    const profile = config!.profiles.find((p) => p.profile_revision === route.profile_revision)
    const guru = byId.get(route.guru_id) ?? { id: route.guru_id, name: profile?.display_name ?? route.guru_id, accounts: [], setupIndex: index }
    for (const { account_id } of route.connections) {
      if (!guru.accounts.some((a) => a.id === account_id)) {
        guru.accounts.push({ id: account_id, environment: config!.accounts.find((a) => a.id === account_id)?.environment ?? null })
      }
    }
    byId.set(route.guru_id, guru)
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
}

export const guruName = (gurus: Guru[], id: string | null) => (id ? (gurus.find((g) => g.id === id)?.name ?? id) : "Unknown guru")

// ── Today's numbers and what is held ──

export interface Stats {
  /** Null until the engine's counts for the day are read: before that a zero would be a guess. */
  postsToday: number | null
  tradedToday: number | null
  waiting: number
}

export const guruStats = (day: GuruDayStats | undefined, waiting: number, isRead: boolean): Stats => ({
  postsToday: isRead ? (day?.posts ?? 0) : null,
  tradedToday: isRead ? (day?.traded ?? 0) : null,
  waiting,
})

export interface Holdings {
  cost: number
  gain: number
  stocks: number
}

/** What the owner holds from one guru's calls, in the accounts the setup copies into; none while nothing is held. */
export function guruHoldings(guruId: string, accounts: AccountOverview[], setUpIds: Set<string>): Holdings | null {
  const lots = accounts
    .filter((a) => setUpIds.has(a.account_id))
    .flatMap((a) => a.positions.flatMap((p) => p.lots.filter((l) => l.guru_id === guruId && (num(l.remaining_qty) ?? 0) > 0).map((lot) => ({ lot, symbol: p.symbol }))))
  if (lots.length === 0) return null
  return {
    cost: lots.reduce((sum, { lot }) => sum + (num(lot.remaining_qty) ?? 0) * (num(lot.average_price) ?? 0), 0),
    gain: lots.reduce((sum, { lot }) => sum + (num(lot.unrealized_pl) ?? 0), 0),
    stocks: new Set(lots.map((l) => l.symbol)).size,
  }
}

// ── The performance chart ──

export type TrendRange = "7d" | "30d" | "90d" | "all"

export const TREND_RANGES: { value: TrendRange; label: string; days: number | null }[] = [
  { value: "7d", label: "7D", days: 7 },
  { value: "30d", label: "30D", days: 30 },
  { value: "90d", label: "90D", days: 90 },
  { value: "all", label: "All", days: null },
]

export interface TrendRow {
  day: string
  value: number
}

const DAY = 86_400_000
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const dayBefore = (day: string) => isoDay(Date.parse(`${day}T12:00:00Z`) - DAY)

/**
 * The cumulative realized profit by day inside a window, starting from what stood the day before it began (nothing, for all
 * time), so the line has somewhere to start. Empty when no sale closed inside the window.
 * shortcut: the window edge is a UTC day, not the Settings zone's, fine for a chart, never used for money.
 */
export function trendRows(series: GuruPerformance["series"], days: number | null, now: Date): TrendRow[] {
  const points = series.map((p) => ({ day: p.day, value: Number(p.cumulative_usd) }))
  const cutoff = days === null ? null : isoDay(now.getTime() - days * DAY)
  const inside = cutoff === null ? points : points.filter((p) => p.day >= cutoff)
  const first = inside[0]
  if (!first) return []
  const start = cutoff === null ? 0 : (points.filter((p) => p.day < cutoff).at(-1)?.value ?? 0)
  return [{ day: dayBefore(cutoff ?? first.day), value: start }, ...inside]
}
