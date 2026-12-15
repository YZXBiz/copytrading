import { format, parseISO } from "date-fns"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { href } from "@/features/shell/route"
import { DayPicker } from "./DayPicker"
import type { DaySummary } from "./post-bucket"
import styles from "./activity.module.css"

/** The day in money and the calls that wait, first (a quiet bar while the day is still being read); under it the day picker. */
export function ActivityHeader({ day, today, summary, onDayChange }: { day: string; today: string; summary: DaySummary | null; onDayChange: (day: string) => void }) {
  return (
    <header className={styles.header} aria-label="Activity header">
      {summary ? (
        <p className={styles.summary} role="status" aria-live="polite">
          {summary.trades}
          {summary.waiting && (
            <>
              {" "}
              {/* Answered on the account's page, where the menu bar's "waiting for you" also goes. */}
              <a href={href("accounts", summary.waiting.accountId)}>{summary.waiting.text}</a>.
            </>
          )}
        </p>
      ) : (
        <Skeleton label="Reading the day" lines={1} className={styles.summary} />
      )}
      {/* The app's header already shows the page's name; the heading stays for screen readers, with the day the picker shows. */}
      <h1 id="activity-title" className={styles.srOnly}>
        Activity, {format(parseISO(day), "EEEE, MMM d, yyyy")}
      </h1>
      <DayPicker value={day} today={today} onChange={onDayChange} />
    </header>
  )
}
