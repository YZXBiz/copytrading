import { type ReactNode, useId, useMemo } from "react"
import { motion, useReducedMotion } from "motion/react"
import { motionTokens } from "@/components/arc/lib/motion-tokens"
import { balanceAxis } from "../balance-axis"
import styles from "../account.module.css"

/** The plot's own units; the line keeps its width however they stretch. */
const SIZE = 1000

/** Money over time as one line you can scrub, with its values at the right and its dates under it. `children` sit on the line. */
export function HistoryLine({
  values,
  date,
  point,
  onPoint,
  label,
  says,
  base,
  direction,
  glide,
  onGlided,
  endDot = true,
  children,
}: {
  values: number[]
  /** What the axis says under a point. */
  date: (index: number) => string
  /** The point under the pointer; null when there is none. */
  point: number | null
  onPoint: (index: number | null) => void
  /** What the line is, for a screen reader. */
  label: string
  /** A point read out loud: its value and its time. */
  says: (index: number) => string
  /** A value drawn as a dashed line across the plot, such as break-even. */
  base?: number
  /** Which way it went, for its color; ink when it went nowhere. */
  direction?: "up" | "down"
  /** The line moves to its new points instead of jumping: only when the owner chose another range. */
  glide?: boolean
  onGlided?: () => void
  /** Whether the newest point is marked; not when something else stands on it. */
  endDot?: boolean
  /** Marks on the line; `top` places a value as a percentage down the plot. */
  children?: (top: (value: number) => number) => ReactNode
}) {
  const fill = useId()
  const reduced = useReducedMotion()
  const last = values.length - 1
  const axis = useMemo(() => balanceAxis(base === undefined ? values : [...values, base]), [values, base])
  const x = (i: number) => (i / last) * SIZE
  const y = (value: number) => (1 - (value - axis.domain[0]) / Math.max(1e-9, axis.domain[1] - axis.domain[0])) * SIZE
  const top = (value: number) => y(value) / 10
  const points = values.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(" ")
  const area = `0,${SIZE} ${points} ${SIZE},${SIZE}`
  const transition = glide && !reduced ? motionTokens.spring.smooth : { duration: 0 }
  // Five dates under the line, each once: a short range can say the same day twice.
  const dates = [0, 1, 2, 3, 4].map((n) => Math.round((n / 4) * last)).map((at) => ({ at, text: date(at) })).filter((d, i, all) => i === 0 || d.text !== all[i - 1]!.text)
  const at = point ?? last

  return (
    <div className={styles.chart} data-direction={direction}>
      <div className={styles.plot} onPointerLeave={() => onPoint(null)}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} preserveAspectRatio="none" aria-hidden="true">
          <linearGradient id={fill} x2="0" y2="1">
            <stop stopColor="var(--tone)" stopOpacity=".16" />
            <stop offset=".95" stopColor="var(--tone)" stopOpacity="0" />
          </linearGradient>
          {axis.ticks.map((value) => (
            <line key={value} className={styles.chartGuide} x1="0" x2={SIZE} y1={y(value)} y2={y(value)} vectorEffect="non-scaling-stroke" />
          ))}
          {base !== undefined && <line stroke="var(--ink-3)" strokeDasharray="2 4" x1="0" x2={SIZE} y1={y(base)} y2={y(base)} vectorEffect="non-scaling-stroke" />}
          <motion.polygon points={area} fill={`url(#${fill})`} initial={false} animate={{ points: area }} transition={transition} />
          <motion.polyline
            points={points}
            fill="none"
            stroke="var(--tone)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
            initial={false}
            animate={{ points }}
            transition={transition}
            onAnimationComplete={onGlided}
          />
          {point !== null && <line x1={x(point)} x2={x(point)} y1="0" y2={SIZE} stroke="var(--ink-3)" vectorEffect="non-scaling-stroke" />}
        </svg>
        {(endDot || point !== null) && <span className={styles.chartDot} style={{ left: `${x(at) / 10}%`, top: `${top(values[at]!)}%` }} aria-hidden="true" />}
        <input
          className={styles.chartScrubber}
          type="range"
          min="0"
          max={last}
          value={at}
          aria-label={label}
          aria-valuetext={says(at)}
          onChange={(event) => onPoint(Number(event.target.value))}
          onBlur={() => onPoint(null)}
          onPointerMove={(event) => {
            if (event.pointerType !== "mouse") return
            const bounds = event.currentTarget.getBoundingClientRect()
            onPoint(Math.max(0, Math.min(last, Math.round(((event.clientX - bounds.left) / bounds.width) * last))))
          }}
        />
        {children?.(top)}
      </div>
      <div className={styles.chartValues} aria-hidden="true">
        {axis.ticks.map((value) => (
          <span key={value} style={{ top: `${top(value)}%` }}>
            {value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: axis.digits, maximumFractionDigits: axis.digits }).replace("-", "−")}
          </span>
        ))}
      </div>
      <div className={styles.chartDates} aria-hidden="true">
        {dates.map(({ at: i, text }) => (
          <span key={i} style={{ left: `${x(i) / 10}%` }}>
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
