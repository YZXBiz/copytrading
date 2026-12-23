// Times as a person reads them on a post: to the minute. A post's steps, seconds apart, keep their seconds (`stepTime`).

/** 1:41:33 PM: one step of a post, where steps land seconds apart. */
export const stepTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

/** Today, Yesterday, or "Monday, Nov 2". */
export function dayLabel(iso: string, now: Date): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(new Date(iso)).getTime()) / 86_400_000)
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  return new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
}

/** The owner's calendar day around `now`, as the engine's day-stats window. */
export function dayWindow(now: Date): { day_start: string; day_end: string } {
  const start = startOfDay(now)
  return { day_start: start.toISOString(), day_end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1).toISOString() }
}
