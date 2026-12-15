import { useEffect, useMemo, useState } from "react"
import { Message01Icon } from "@/components/icons/Message01Icon"
import type { AccountOverviewPage, SourceActivity } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import { sourceKey } from "@/features/account/post-rows"
import { useSkippedCalls } from "@/features/account/skipped-calls"
import { GuruPostSheet } from "@/features/gurus/GuruPostSheet"
import { guruName } from "@/features/gurus/model"
import { useGurus } from "@/features/gurus/use-gurus"
import { navigate } from "@/features/shell/route"
import { readClock } from "@/lib/clock"
import { getTimeZone } from "@/lib/time-zone"
import { type Loaded } from "@/lib/use-result"
import { ActivityHeader } from "./ActivityHeader"
import { ActivitySkeleton } from "./ActivitySkeleton"
import { ActivityPosts } from "./ActivityTable"
import { CatchUpCard } from "./CatchUpCard"
import { LOOK_MS, markLooked } from "./last-looked"
import { PostsSkeleton } from "./PostsSkeleton"
import { RegionAlert } from "./RegionAlert"
import { activityRows, followedPosts } from "./activity-rows"
import { type PostFilter, dayKey, daySummary, shiftDay } from "./post-bucket"
import { usePosts } from "./use-posts"
import styles from "./activity.module.css"

/** Posts are read a page at a time back this many days, for the catch-up card, and further back for an older day chosen. */
const DAYS = 30
/** A guard on that reading: enough pages for a very busy month, no more. */
const MAX_POSTS = 2000

/** One day: its money and the calls that wait, then that day's posts newest first, each with its accounts' outcome; the chosen post opens beside them. */
export function ActivityScreen({ selectedSequence, accounts }: { selectedSequence: number | null; accounts: Loaded<AccountOverviewPage> }) {
  const [filter, setFilter] = useState<PostFilter>("all")
  const [accountId, setAccountId] = useState<string | null>(null)
  const posts = usePosts((before_seq, limit) => window.copytrading.read.getSourceActivity({ before_seq, limit }), "activity")
  const { gurus, config } = useGurus()
  const now = readClock()
  const zone = getTimeZone()
  const today = dayKey(now, zone)
  const [chosen, setDay] = useState<string | null>(null)
  const day = chosen ?? today
  const accountIds = accounts.status === "ready" ? accounts.data.items.map((a) => a.account_id) : []
  const kinds = accounts.status === "ready" ? accounts.data.items.map((a) => a.environment) : null
  const nameOf = (id: string | null) => guruName(gurus, id)
  // A call the owner skipped on an account's page is not waiting here either: every count, chart and row below is told.
  const skipped = useSkippedCalls()
  const isSkipped = (post: SourceActivity) => skipped.has(sourceKey(post))

  const all = posts.status === "ready" ? posts.items : null
  const oldest = all?.at(-1)
  const items = useMemo(() => (all ? followedPosts(all, config) : null), [all, config])
  // Read back to the day shown, and at least a month for what came in since the owner last looked.
  const back = [day, shiftDay(today, 1 - DAYS)].sort()[0]!
  const [readBack, readAll] = [posts.status === "ready" && posts.hasOlder && posts.older === "idle", oldest !== undefined && dayKey(new Date(oldest.source_at), zone) > back]
  // Keep reading older pages until the oldest post is past that day.
  useEffect(() => {
    if (posts.status === "ready" && readBack && readAll && posts.items.length < MAX_POSTS) posts.showOlder()
  }, [posts, readBack, readAll])

  const dayPosts = useMemo(() => (items ?? []).filter((p) => dayKey(new Date(p.source_at), zone) === day), [items, zone, day])
  const rows = useMemo(() => activityRows(dayPosts, now, nameOf, accountId, isSkipped), [dayPosts, accountId, gurus, skipped]) // eslint-disable-line react-hooks/exhaustive-deps
  const summary = useMemo(() => daySummary(dayPosts, day, zone, now, isSkipped, kinds), [dayPosts, day, zone, skipped, kinds?.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  // While older pages are still being read back to the day, its posts are not all here yet: a sentence or a count now would be short.
  // (`readBack` is false while a page is in flight, so it is not part of this.)
  const dayLoaded = !(posts.status === "ready" && posts.hasOlder && readAll && posts.items.length < MAX_POSTS)
  // The guard stopped the reading before the day: its money and posts are not known, so the page says so instead of "nothing".
  const outOfReach = posts.status === "ready" && posts.hasOlder && posts.items.length >= MAX_POSTS && oldest !== undefined && dayKey(new Date(oldest.source_at), zone) >= day

  // Looking at Activity for a few seconds is having looked: the next opening counts from here. The card on screen keeps its own start.
  useEffect(() => {
    const timer = window.setTimeout(() => document.visibilityState === "visible" && markLooked(readClock()), LOOK_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const open = items?.find((p) => p.sequence === selectedSequence)

  if (posts.status === "loading") return <ActivitySkeleton />
  if (posts.status === "error") return <RegionAlert title="Posts did not load" message={posts.error} onRetry={posts.retry} />
  if (items!.length === 0) {
    return (
      <div className={styles.page}>
        <EmptyState
          icon={<Message01Icon width={24} height={24} aria-hidden="true" />}
          title="No posts yet"
          description="Posts from the gurus you copy appear here as they arrive."
          action={
            <Button variant="secondary" size="sm" onClick={() => navigate("settings", "connections")}>
              Open Connections
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <section className={styles.page} aria-labelledby="activity-title">
      <CatchUpCard posts={items!} now={now} nameOf={nameOf} />
      <ActivityHeader day={day} today={today} summary={outOfReach ? { trades: "Posts this far back are not loaded.", waiting: null } : dayLoaded ? summary : null} onDayChange={setDay} />
      {outOfReach ? null : dayLoaded ? (
        <ActivityPosts rows={rows} now={now} accountIds={accountIds} accountId={accountId} onAccountChange={setAccountId} filter={filter} onFilterChange={setFilter} />
      ) : (
        <PostsSkeleton />
      )}
      <GuruPostSheet post={open} guruName={open ? nameOf(open.guru_id) : ""} now={now} accounts={accounts.status === "ready" ? accounts.data.items : []} onClose={() => navigate("activity")} onChanged={posts.refresh} />
    </section>
  )
}
