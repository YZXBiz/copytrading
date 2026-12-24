import { useEffect, useMemo } from "react"
import type { AccountOverview } from "../../../shared/contract"
import { followSkipped } from "@/features/account/skipped-calls"
import { useResult } from "@/lib/use-result"
import { useEngineState } from "./engine-state"
import { splitRecords } from "./records"
import { useCopyingStatus } from "./use-copying-status"

/** The same empty list each time, so nothing redraws while the accounts are read. */
const NONE: AccountOverview[] = []

/** What every page stands on, on the Mac and on the phone alike: the engine, the accounts, the saved setup and whether copying is on. */
export function useDesk() {
  useEffect(() => {
    const following = followSkipped()
    return () => void following.then((stop) => stop())
  }, [])
  const engine = useEngineState()
  // Reads again when the engine finishes starting, then every 5 s: balance, holdings and copying state move on their own.
  const read = useResult(() => window.copytrading.read.getAccounts(), `accounts:${engine.state}`, 5000)
  // The saved setup says which accounts are live; the rest are records left from earlier runs.
  const setup = useResult(() => window.copytrading.read.getSetup(), `setup:${engine.state}`, 5000)
  const config = setup.status === "ready" ? (setup.data?.configuration ?? null) : undefined
  const items = read.status === "ready" ? read.data.items : NONE
  const { live, old } = useMemo(() => splitRecords(items, config), [items, config])
  // Old records last, so a page that looks for an account finds one that copies first.
  const all = useMemo(() => (old.length > 0 ? [...live, ...old] : live), [live, old])
  const accounts = read.status === "ready" ? { ...read, data: { ...read.data, items: all } } : read
  const copying = useCopyingStatus(engine, live)
  return { engine, accounts, config, live, old, copying, all }
}

export type Desk = ReturnType<typeof useDesk>
