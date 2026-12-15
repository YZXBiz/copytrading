import { useState } from "react"
import type { TradingStatus } from "../../../shared/contract"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { dateTime } from "@/lib/format"
import { copyingProblem, problemRoute } from "./copying-problem"
import styles from "./copying-status.module.css"

interface Props {
  status: TradingStatus | null
  /** A setup is saved, so there is something to start. */
  hasSetup: boolean
  /** The page below has its own Start copying (an account's page): the banner says why and leaves the button to the page. */
  pageStarts: boolean
  onChanged: () => void
}

/** Above every page while copying is off or has a problem: what is wrong, since when, and the one thing to press. */
export function CopyingBanner({ status, hasSetup, pageStarts, onChanged }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!status) return null

  if (status.state === "degraded" || status.state === "failed") {
    const fix = problemRoute(status)
    return (
      <div className={styles.banner}>
        <Alert tone={status.state === "failed" ? "danger" : "warning"} title={status.state === "failed" ? "Copying stopped on an error" : "Copying has a problem"}>
          <span className={styles.bannerRow}>
            <span>{copyingProblem(status)}</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => (window.location.hash = fix.href)}>
              {fix.label}
            </Button>
          </span>
        </Alert>
      </div>
    )
  }

  // Copying that was never on is a setup still being finished, and Getting Started covers it.
  if (status.state !== "paused" || !hasSetup || !status.last_copying_at) return null

  async function start() {
    setPending(true)
    setError(null)
    const result = await window.copytrading.act.startCopying()
    setPending(false)
    if (result.ok) onChanged()
    else if (!result.cancelled) setError(result.error)
  }

  return (
    <div className={styles.banner}>
      <Alert tone="warning" title={`Copying has been paused since ${dateTime(status.last_copying_at)}`}>
        <span className={styles.bannerRow}>
          <span>{error ?? (status.not_resumed ? `CopyTrading reopened and could not start copying again: ${status.not_resumed}` : "New posts are not being copied into your accounts.")}</span>
          {!pageStarts && (
            <Button type="button" size="sm" loading={pending} onClick={start}>
              Start copying
            </Button>
          )}
        </span>
      </Alert>
    </div>
  )
}
