import { useId } from "react"
import { Badge } from "@/components/arc/badge/badge"
import { GuruFace } from "@/components/desk/Faces"
import page from "@/features/account/account.module.css"
import { badgeTone, COPYING_TITLE } from "@/features/account/copying"
import { href } from "@/features/shell/route"
import { readClock } from "@/lib/clock"
import { money, signedMoney } from "@/lib/format"
import { DayBars, fewDays } from "./DayBars"
import { trendRows } from "./model"
import type { GuruRow } from "./use-gurus"
import styles from "./gurus.module.css"

const direction = (n: number) => (Math.abs(n) < 0.005 ? undefined : n < 0 ? "down" : "up")

/** What sales made day by day, against break-even. */
function Trend({ values }: { values: number[] }) {
  const fill = useId()
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)]
  const y = (value: number) => (high === low ? 50 : 94 - ((value - low) / (high - low)) * 88)
  const points = values.map((value, i) => `${((i / (values.length - 1)) * 300).toFixed(1)},${y(value).toFixed(1)}`).join(" ")
  return (
    <svg className={styles.trend} viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
      <linearGradient id={fill} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".18" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
      <line x1="0" x2="300" y1={y(0)} y2={y(0)} stroke="var(--ink-3)" strokeDasharray="2 4" strokeOpacity=".6" vectorEffect="non-scaling-stroke" />
      {values.length > 1 && <polygon points={`0,100 ${points} 300,100`} fill={`url(#${fill})`} />}
      {values.length > 1 && <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}

/** One guru: what sales on their calls made, how it went, and what is held of theirs. Before the first sale, how what is held does. A figure that is not read yet is blank, never a zero. `where` names the account, when there is more than one. */
export function GuruCard({ row: { guru, state, failed, performance, held }, where }: { row: GuruRow; where: boolean }) {
  const sold = performance !== null && performance.closed_trades > 0
  const figure = sold ? Number(performance.realized_usd) : performance && held ? held.gain : null
  const said = failed ? "Not loaded" : performance ? (sold || held ? null : "Nothing bought yet") : guru.accounts.length > 0 ? null : "Not copied into an account"
  return (
    <a className={styles.card} href={href("gurus", guru.id)}>
      <span className={styles.who}>
        <GuruFace name={guru.name} size={36} />
        <span>
          <b>{guru.name}</b>
          {where && guru.accounts.length > 0 && <small>{guru.accounts.map((a) => `${a.id}${a.environment === "live" ? " (live)" : ""}`).join(", ")}</small>}
        </span>
        {state && (
          <Badge tone={badgeTone(state)} dot>
            {COPYING_TITLE[state.word]}
          </Badge>
        )}
      </span>
      <span className={styles.made} title={failed ?? undefined}>
        {figure !== null && <b className={page.moved} data-direction={direction(figure)}>{signedMoney(figure)}</b>}
        {said && <small>{said}</small>}
      </span>
      {performance && fewDays(performance.series) ? (
        <DayBars series={performance.series} />
      ) : (
        <span className={styles.line} data-direction={figure === null ? undefined : direction(figure)}>
          <Trend values={performance ? trendRows(performance.series, null, readClock()).map((r) => r.value) : []} />
        </span>
      )}
      <span className={styles.ends}>
        <span>{sold ? `${performance.winning_trades} of ${performance.closed_trades} won` : figure !== null && "Nothing sold yet"}</span>
        <span>{held && `${money(held.cost + held.gain)} held`}</span>
      </span>
    </a>
  )
}
