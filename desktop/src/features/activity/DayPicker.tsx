import { useMemo } from "react"
import { ArrowLeft01Icon } from "@/components/icons/ArrowLeft01Icon"
import { ArrowRight01Icon } from "@/components/icons/ArrowRight01Icon"
import { DatePicker } from "@/components/arc/date-picker/date-picker"
import { Button } from "@/components/arc/button/button"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { shiftDay } from "./post-bucket"
import styles from "./activity.module.css"

/** A day key like "2026-11-04" as that day in the reader's own calendar. */
const dayOf = (key: string) => {
  const [year, month, day] = key.split("-").map(Number)
  return new Date(year!, month! - 1, day!)
}
const keyOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

/** One day: the day before and after it a press away, any day in a calendar. A day after today is not offered. */
export function DayPicker({ value, today, onChange }: { value: string; today: string; onChange: (day: string) => void }) {
  const selected = useMemo(() => dayOf(value), [value])
  const latest = useMemo(() => dayOf(today), [today])
  return (
    <div className={styles.picker}>
      <Tooltip content="Day before">
        <Button variant="ghost" size="sm" aria-label="Day before" onClick={() => onChange(shiftDay(value, -1))}>
          <ArrowLeft01Icon width={16} height={16} aria-hidden="true" />
        </Button>
      </Tooltip>
      <DatePicker
        className={styles.dayField}
        label="Day"
        value={selected}
        maxDate={latest}
        showToday
        onChange={(date) => {
          if (date) onChange(keyOf(date) > today ? today : keyOf(date))
        }}
      />
      <Tooltip content="Day after">
        <Button variant="ghost" size="sm" aria-label="Day after" disabled={value >= today} onClick={() => onChange(shiftDay(value, 1))}>
          <ArrowRight01Icon width={16} height={16} aria-hidden="true" />
        </Button>
      </Tooltip>
    </div>
  )
}
