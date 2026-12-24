import { type PointerEvent, useId } from "react"
import styles from "./phone.module.css"

const SIZE = 1000

export type Tone = "up" | "down" | "flat"
export const toneOf = (n: number | null | undefined): Tone => (n == null || Math.abs(n) < 0.005 ? "flat" : n < 0 ? "down" : "up")

/** Money over time as one line from edge to edge. A finger moved along it reads each point. */
export function Line({ values, tone, label, base, baseColor = "var(--call)", dots = [], point = null, onPoint }: {
  values: number[]
  tone: Tone
  /** What the line shows, for VoiceOver. */
  label: string
  /** A price drawn across it, such as the one the guru named. */
  base?: number
  /** Its color: orange is the price a guru named. */
  baseColor?: string
  /** Points worth a mark, such as the days shares were bought. */
  dots?: number[]
  point?: number | null
  onPoint?: (index: number | null) => void
}) {
  const fill = useId()
  const last = values.length - 1
  if (last < 1) return <div className={styles.line} />
  const all = base === undefined ? values : [...values, base]
  const [low, high] = [Math.min(...all), Math.max(...all)]
  const x = (i: number) => (i / last) * SIZE
  const y = (value: number) => (high === low ? 0.5 : 0.94 - ((value - low) / (high - low)) * 0.88) * SIZE
  const path = values.map((value, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join("")
  const place = (i: number) => ({ left: `${x(i) / 10}%`, top: `${y(values[i]!) / 10}%` })
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    onPoint?.(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * last))))
  }
  const end = () => onPoint?.(null)
  return (
    <div className={styles.line} data-tone={tone} role="img" aria-label={label}>
      <div onPointerDown={onPoint && move} onPointerMove={onPoint && move} onPointerUp={end} onPointerCancel={end} onPointerLeave={end}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} preserveAspectRatio="none" aria-hidden="true">
          <linearGradient id={fill} x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".2" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <path d={`${path}L${SIZE} ${SIZE}L0 ${SIZE}Z`} fill={`url(#${fill})`} />
          {base !== undefined && <path d={`M0 ${y(base)}H${SIZE}`} stroke={baseColor} strokeWidth="1.5" strokeDasharray="2 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {point !== null && <i className={styles.hair} style={{ left: `${x(point) / 10}%` }} />}
        {dots.map((i) => <i key={i} className={styles.buy} style={place(i)} />)}
        <i className={styles.now} style={place(point ?? last)} />
      </div>
    </div>
  )
}
