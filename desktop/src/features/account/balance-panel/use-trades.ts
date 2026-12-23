import type { AccountFeedItem } from "../../../../shared/contract"
import { useResult } from "@/lib/use-result"
import { type ChartTrade, tradesOf } from "./pins"

const PAGE = 100
/** A guard on reading back: a thousand trades is more than any month shown. */
const MAX_PAGES = 10

const NONE: ChartTrade[] = []

/** What this account bought and sold since `since`, for the marks on its balance line; none while it loads or when it can't be read, so the line stands on its own. */
export function useTrades(accountId: string, since: number | null, version: number): ChartTrade[] {
  const result = useResult(
    async () => {
      const items: AccountFeedItem[] = []
      let before: number | null = null
      for (let page = 0; since !== null && page < MAX_PAGES; page++) {
        const read = await window.copytrading.read.getAccountFeed({ account_id: accountId, limit: PAGE, ...(before !== null && { before_seq: before }) })
        if (!read.ok) return read
        items.push(...read.value.items)
        before = read.value.next_before_seq
        const oldest = read.value.items.at(-1)
        if (before === null || (oldest && Date.parse(oldest.at) < since)) break
      }
      return { ok: true as const, value: tradesOf(items) }
    },
    `${accountId}:${since}:${version}`,
    60_000,
  )
  return result.status === "ready" ? result.data : NONE
}
