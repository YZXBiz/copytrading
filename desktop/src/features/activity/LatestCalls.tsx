import { useMemo } from "react"
import { getTimeZone } from "@/lib/time-zone"
import { CallLines } from "./CallLines"
import { groupCalls } from "./call-rows"
import { useCalls } from "./calls-store"

/** The calls that wait and the latest day's, under a page about something else: an account's, or everyone's. A whole day, so its count and total are right. The rest are in Calls. */
export function LatestCalls({ account }: { account: string | null }) {
  const { rows, now } = useCalls()
  const zone = getTimeZone()
  const latest = useMemo(() => {
    const groups = groupCalls((rows ?? []).filter((row) => row.state !== "talk" && (account === null || row.accounts.includes(account))), now, zone)
    return groups.slice(0, groups[0]?.key === "waiting" ? 2 : 1).flatMap((group) => group.rows)
  }, [rows, account, now, zone])
  return latest.length > 0 && <CallLines rows={latest} account={account} list={`latest:${account}`} />
}
