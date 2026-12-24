import type { AccountOverview, GuruPerformance, Result, TradingConfiguration } from "../../../shared/contract"
import { type CopyingState, accountCopying } from "@/features/account/copying"
import { useCalls } from "@/features/activity/calls-store"
import { type Loaded, useResult } from "@/lib/use-result"
import { type Guru, type Holdings, guruDirectory, guruHoldings } from "./model"

/** The gurus the saved setup copies. Until the setup is read, or when none is saved, there are none. */
export function useGurus(): { gurus: Guru[]; config: TradingConfiguration | null; setup: Loaded<unknown> & { retry: () => void } } {
  const setup = useResult(() => window.copytrading.read.getSetup(), "setup")
  const config = setup.status === "ready" ? (setup.data?.configuration ?? null) : null
  return { gurus: guruDirectory(config), config, setup }
}

/** The last read of each guru in each account, for a minute: the sidebar and the gurus' pages share them, and while the window is hidden they stand. Each one costs the engine a walk through the account's whole ledger. */
const kept = new Map<string, { at: number; read: Promise<Result<GuruPerformance>> }>()

/** What one guru's calls made in one account. */
export function performanceOf(account_id: string, guru_id: string): Promise<Result<GuruPerformance>> {
  const key = `${account_id} ${guru_id}`
  const had = kept.get(key)
  if (had && (document.hidden || Date.now() - had.at < 55_000)) return had.read
  const read = window.copytrading.read.getGuruPerformance({ account_id, guru_id }).catch((e: unknown): Result<GuruPerformance> => ({ ok: false, error: e instanceof Error ? e.message : "The request failed." }))
  kept.set(key, { at: Date.now(), read })
  // One that failed is asked again the next time, not remembered.
  void read.then((result) => !result.ok && kept.get(key)?.read === read && kept.delete(key))
  return read
}

/** Each guru's performance in the first account they are copied into (the one their page opens on); null for a guru with no account. One failed read fails only that guru. */
function useGuruPerformances(gurus: Guru[]) {
  const key = gurus.map((g) => `${g.id}:${g.accounts[0]?.id ?? ""}`).join("|")
  return useResult<Record<string, Result<GuruPerformance | null>>>(
    async () => {
      const reads = await Promise.all(gurus.map((g): Promise<Result<GuruPerformance | null>> => (g.accounts[0] ? performanceOf(g.accounts[0].id, g.id) : Promise.resolve({ ok: true, value: null }))))
      return { ok: true, value: Object.fromEntries(gurus.map((g, i) => [g.id, reads[i]!])) }
    },
    `performances:${key}`,
    60_000,
  )
}

/** A guru as their card shows them. What is not read yet is null. */
export interface GuruRow {
  guru: Guru
  /** Why an account of theirs is not copying them now; nothing while all do. */
  state: CopyingState | undefined
  failed: string | null
  performance: GuruPerformance | null
  held: Holdings | null
}

/** Whether the gurus go into more than one account, so a card has to say which. */
export const manyAccounts = (gurus: Guru[]) => new Set(gurus.flatMap((g) => g.accounts.map((a) => a.id))).size > 1

/** The gurus side by side, the one whose sales made most first, and what did not load. */
export function useGuruRows(gurus: Guru[], items: AccountOverview[], setUpAccountIds: Set<string>): { rows: GuruRow[]; failed: { title: string; error: string; retry: () => void } | null } {
  const { status } = useCalls()
  const performances = useGuruPerformances(gurus)
  const rows = gurus
    .map((guru) => {
      const read = performances.status === "ready" ? performances.data[guru.id] : undefined
      // The same account as the row's performance (the first the guru copies into): real and paper money are never added together.
      const first = guru.accounts[0]?.id
      const states = guru.accounts.flatMap((a) => items.find((o) => o.account_id === a.id) ?? []).map((o) => accountCopying(o, status))
      return {
        guru,
        state: states.find((s) => s.word !== "copying"),
        failed: read && !read.ok ? read.error : null,
        performance: read?.ok ? read.value : null,
        held: guruHoldings(guru.id, items, new Set(first && setUpAccountIds.has(first) ? [first] : [])),
      }
    })
    .sort((a, b) => Number(b.performance?.realized_usd ?? 0) - Number(a.performance?.realized_usd ?? 0))
  const failed = performances.status === "error" ? { title: "What their calls made did not load", error: performances.error, retry: performances.retry } : null
  return { rows, failed }
}
