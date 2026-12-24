import { useMemo } from "react"
import desk from "@/components/desk/desk.module.css"
import { navigate } from "@/features/shell/route"
import { getTimeZone } from "@/lib/time-zone"
import { CallLines } from "./CallLines"
import { groupCalls } from "./call-rows"
import { useCalls } from "./calls-store"
import styles from "./calls.module.css"

/** The calls that wait and the latest day's, under a page about something else: an account's, or everyone's. A whole day, so its count and total are right. The rest are in Calls, one press away. */
export function LatestCalls({ account }: { account: string | null }) {
  const { rows, now, accounts, setTab, setOnly } = useCalls()
  const zone = getTimeZone()
  const latest = useMemo(() => {
    const groups = groupCalls((rows ?? []).filter((row) => row.state !== "talk" && (account === null || row.accounts.includes(account))), now, zone)
    return groups.slice(0, groups[0]?.key === "waiting" ? 2 : 1).flatMap((group) => group.rows)
  }, [rows, account, now, zone])
  if (latest.length === 0) return null
  return (
    <>
      <CallLines rows={latest} account={account} list={`latest:${account}`} />
      <div className={styles.older}>
        <button
          type="button"
          className={desk.raised}
          onClick={() => {
            setTab("all")
            setOnly(accounts.length > 1 ? account : null)
            navigate("activity")
          }}
        >
          All calls
        </button>
      </div>
    </>
  )
}
