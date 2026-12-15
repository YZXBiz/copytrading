import { useState } from "react"
import type { TradingStatus } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { PauseIcon } from "@/components/icons/PauseIcon"

/** On every page while copying runs: stops copying into every account. Main asks first, as it does for the menu bar's Pause. */
export function PauseAll({ status, onChanged }: { status: TradingStatus | null; onChanged: () => void }) {
  const [pending, setPending] = useState(false)
  if (status?.state !== "running" && status?.state !== "degraded") return null

  async function pause() {
    setPending(true)
    const result = await window.copytrading.act.pauseTrading()
    setPending(false)
    if (result.ok) onChanged()
  }

  return (
    <Tooltip content="Pause copying into every account until you start copying again." side="bottom">
      <Button type="button" variant="secondary" size="sm" loading={pending} onClick={pause}>
        <PauseIcon width={16} height={16} aria-hidden="true" />
        Pause all
      </Button>
    </Tooltip>
  )
}
