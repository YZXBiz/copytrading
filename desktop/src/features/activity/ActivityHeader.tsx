import { format, parseISO } from "date-fns"
import { href } from "@/features/shell/route"
import { DayPicker } from "./DayPicker"
import type { DaySummary } from "./post-bucket"
import styles from "./activity.module.css"

/** The day in money and the calls that wait, first; under it the day on the left and the day picker on the right. */
export function ActivityHeader({ day, today, summary, onDayChange }: { day: string; today: string; summary: DaySummary; onDayChange: (day: string) => void }) {
  return (
    <header className={styles.header} aria-label="Activity header">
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
      <div className={styles.headerText}>
        {/* The app's header already shows the page's name; the heading stays for screen readers. */}
        <h1 id="activity-title" className={styles.srOnly}>
          Activity
        </h1>
        <p>{format(parseISO(day), "EEEE, MMM d, yyyy")}</p>
      </div>
      <DayPicker value={day} today={today} onChange={onDayChange} />
    </header>
  )
}
