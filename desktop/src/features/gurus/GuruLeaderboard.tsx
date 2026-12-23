import type { AccountOverviewPage } from "../../../shared/contract"
import { Badge } from "@/components/arc/badge/badge"
import desk from "@/components/desk/desk.module.css"
import { GuruFace } from "@/components/desk/Faces"
import page from "@/features/account/account.module.css"
import { accountCopying, badgeTone, COPYING_TITLE } from "@/features/account/copying"
import { RegionNote } from "@/features/account/RegionNote"
import { useCalls } from "@/features/activity/calls-store"
import { dayWindow } from "@/features/activity/time"
import { href } from "@/features/shell/route"
import { money, signedMoney } from "@/lib/format"
import { readClock } from "@/lib/clock"
import { type Loaded, useResult } from "@/lib/use-result"
import { type Guru, guruHoldings } from "./model"
import { useGuruPerformances } from "./use-gurus"
import styles from "./gurus.module.css"

const direction = (n: number) => (Math.abs(n) < 0.005 ? undefined : n < 0 ? "down" : "up")

/** The gurus side by side, the one whose sales made most first: posts today, sales that made money, what they made and what is held. A figure that is not read yet is blank, never a zero. */
export function GuruLeaderboard({ gurus, accounts, setUpAccountIds }: { gurus: Guru[]; accounts: Loaded<AccountOverviewPage>; setUpAccountIds: Set<string> }) {
  const { status } = useCalls()
  const window_ = dayWindow(readClock())
  const day = useResult(() => window.copytrading.read.getGuruDayStats(window_), `day:${window_.day_start}`, 30_000)
  const performances = useGuruPerformances(gurus)
  const items = accounts.status === "ready" ? accounts.data.items : []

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
        posts: day.status === "ready" ? (day.data.gurus.find((s) => s.guru_id === guru.id)?.posts ?? 0) : null,
        held: guruHoldings(guru.id, items, new Set(first && setUpAccountIds.has(first) ? [first] : [])),
      }
    })
    .sort((a, b) => Number(b.performance?.realized_usd ?? 0) - Number(a.performance?.realized_usd ?? 0))

  const failed = day.status === "error" ? { title: "Today's posts did not load", error: day.error, retry: day.retry } : performances.status === "error" ? { title: "What their calls made did not load", error: performances.error, retry: performances.retry } : null

  return (
    <>
      <header className={desk.bar}>
        <h1>Gurus</h1>
      </header>
      <div className={desk.scroll}>
        {failed && (
          <div className={page.messages}>
            <RegionNote title={failed.title} message={failed.error} onRetry={failed.retry} />
          </div>
        )}
        <section className={styles.board} aria-label="Gurus">
          <div className={`${desk.band} ${page.columns}`}>
            <span>Guru</span>
            <span>Posts today</span>
            <span>Winning sales</span>
            <span>Made so far</span>
            <span>Held now</span>
          </div>
          <ul className={page.list}>
            {rows.map(({ guru, state, failed: error, performance, posts, held }) => (
              <li key={guru.id} className={page.row}>
                <GuruFace name={guru.name} size={24} />
                <span className={page.quiet}>
                  <a className={page.link} href={href("gurus", guru.id)}>
                    {guru.name}
                  </a>
                  {guru.accounts.length > 0 && ` into ${guru.accounts.map((a) => `${a.id}${a.environment === "live" ? " (live)" : ""}`).join(", ")}`}
                </span>
                <span>
                  {state && (
                    <Badge tone={badgeTone(state)} dot>
                      {COPYING_TITLE[state.word]}
                    </Badge>
                  )}
                </span>
                <span className={page.dim}>{posts ?? ""}</span>
                <span className={page.dim} title={error ?? undefined}>
                  {performance ? (performance.closed_trades > 0 ? `${performance.winning_trades} of ${performance.closed_trades}` : "No sales yet") : error ? "Not loaded" : ""}
                </span>
                <span className={page.moved} data-direction={direction(Number(performance?.realized_usd ?? 0))}>
                  {performance ? signedMoney(performance.realized_usd) : ""}
                </span>
                <span>{held ? money(held.cost + held.gain) : <span className={page.muted}>Nothing</span>}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
