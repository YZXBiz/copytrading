import { getTimeZone } from "@/lib/time-zone"

// Dates read in the zone chosen in Settings, not the block's fixed UTC.
const dateFormat = (options: Intl.DateTimeFormatOptions, time: number) =>
  new Intl.DateTimeFormat("en-US", { timeZone: getTimeZone(), ...options }).format(time)

/** "Fri, Oct 16, 2026, 1:41 PM": a close's own time, as the readout says it. */
export const formatWeekday = (time: number) =>
  dateFormat(
    {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    },
    time
  )
