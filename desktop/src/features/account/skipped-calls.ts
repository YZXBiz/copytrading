import { useMemo, useSyncExternalStore } from "react"
import type { SkippedCalls, SourceActivity } from "../../../shared/contract"
import { everyWhileVisible } from "@/lib/visible-interval"

// The waiting calls the owner chose to skip (ADR-0007). Main keeps the one list, so the Mac window, the phone and the menu
// bar all show the same calls; this file holds the page's copy of it.

/** What a skip is kept under: the post, however often it is read again. */
export const sourceKey = (post: SourceActivity) => post.source_id ?? String(post.sequence)
/** How long a skip can be undone in place. */
export const UNDO_MS = 10_000
const READ_MS = 5000

// null until the first read, so a call skipped earlier is never shown as waiting meanwhile.
let now: SkippedCalls | null = null
// Counts the presses: a read that began before one would put back what it changed.
let presses = 0
const listeners = new Set<() => void>()
export const skippedNow = () => now

function show(next: SkippedCalls) {
  if (now && Object.keys(now).sort().join() === Object.keys(next).sort().join()) return
  now = next
  listeners.forEach((listener) => listener())
}

async function read() {
  const began = presses
  const result = await window.copytrading.read.getSkippedCalls()
  if (result.ok && began === presses) show(result.value)
}

async function set(ids: string[], skipped: boolean) {
  if (ids.length === 0) return
  const mine = ++presses
  const others = Object.entries(now ?? {}).filter(([id]) => !ids.includes(id))
  show(Object.fromEntries([...others, ...(skipped ? ids.map((id) => [id, Date.now()] as const) : [])]))
  const result = await window.copytrading.act.setSkippedCalls({ ids, skipped })
  if (mine !== presses) return
  if (result.ok) show(result.value)
  else await read()
}

/** Skips every call in `ids` at once. */
export const skipCalls = (ids: string[]) => set(ids, true)
/** Brings exactly these calls back, however many skips came since. */
export const unskipCalls = (ids: string[]) => set(ids, false)

/** Earlier versions kept the list in the window's own storage: it moves to main once. */
const OLD_KEY = "skippedWaitingCalls"
export async function followSkipped(): Promise<() => void> {
  const old = localStorage.getItem(OLD_KEY)
  if (old) {
    let ids: string[] = []
    try {
      ids = Object.keys(JSON.parse(old) as object)
    } catch {
      // Unreadable is the same as empty.
    }
    const moved = await window.copytrading.act.setSkippedCalls({ ids, skipped: true })
    if (moved.ok) localStorage.removeItem(OLD_KEY)
  }
  return everyWhileVisible(() => void read(), READ_MS)
}

const subscribe = (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener))

/** Whether a call is skipped, the same everywhere; null until the list is read. */
export function useSkippedCalls(): { has: (sourceId: string) => boolean } | null {
  const list = useSyncExternalStore(subscribe, skippedNow)
  // The same object until the list changes, so a screen can recount only when a call is skipped or brought back.
  return useMemo(() => list && { has: (sourceId: string) => sourceId in list }, [list])
}
