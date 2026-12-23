import { useMemo } from "react"
import type { SourceActivityPage } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { Message01Icon } from "@/components/icons/Message01Icon"
import { readableText } from "@/features/activity/reading"
import { postSymbol } from "@/features/gurus/model"
import { href } from "@/features/shell/route"
import { SymbolMark } from "@/features/stock/TickerLink"
import { dateTime, monthDay, timeOfDay } from "@/lib/format"
import { type Loaded } from "@/lib/use-result"
import styles from "./account.module.css"
import { postRows, sourceKey } from "./post-rows"
import { RegionNote } from "./RegionNote"
import { unskipCalls } from "./skipped-calls"
import type { WaitingCall } from "./waiting"

const SHOWN = 8

/** What became of the last calls in this account, newest first; the whole story, chat included, is in Activity. */
export function LatestPosts({ accountId, posts, calls, now, skipped }: { accountId: string; posts: Loaded<SourceActivityPage> & { retry: () => void }; calls: WaitingCall[]; now: Date; skipped: (sourceId: string) => boolean }) {
  const rows = useMemo(
    () => (posts.status === "ready" ? postRows(posts.data.items, calls, accountId, now, skipped).filter((row) => !row.call && row.filter !== "ignored").slice(0, SHOWN) : []),
    [posts, calls, accountId, now, skipped],
  )
  const today = monthDay(now.toISOString())
  return (
    <section aria-labelledby="latest-title">
      <header className={styles.sideHead}>
        <h2 id="latest-title" className={styles.sideTitle}>
          Latest
        </h2>
        <a href={href("activity")} className={styles.sideLink}>
          See all
        </a>
      </header>
      {posts.status === "loading" && <Skeleton label="Loading posts" lines={4} className={styles.sideNote} />}
      {posts.status === "error" && <RegionNote title="Guru posts did not load" message={posts.error} onRetry={posts.retry} />}
      {posts.status === "ready" && rows.length === 0 && <p className={styles.sideNote}>Calls from the gurus you copy show up here.</p>}
      {rows.length > 0 && (
        <ul className={styles.latest}>
          {rows.map((row) => {
            const symbol = postSymbol(row.post)
            const day = monthDay(row.post.source_at)
            const text = row.meaning || row.label
            return (
              <li key={row.post.sequence} data-quiet={row.filter !== "traded" || undefined}>
                {symbol ? (
                  <SymbolMark symbol={symbol} size={28} />
                ) : (
                  <span className={styles.latestMark}>
                    <Message01Icon width={16} height={16} aria-hidden="true" />
                  </span>
                )}
                <a href={href("activity", String(row.post.sequence))} title={`${text}. ${readableText(row.post)}`}>
                  {text}
                </a>
                {/* A skip places nothing, so until the call expires it can come back. */}
                {row.skipped ? (
                  <Button type="button" size="sm" variant="secondary" onClick={() => unskipCalls([sourceKey(row.post)])}>
                    Bring back
                  </Button>
                ) : (
                  <time dateTime={row.post.source_at} title={dateTime(row.post.source_at)}>
                    {day === today ? timeOfDay(row.post.source_at) : day}
                  </time>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
