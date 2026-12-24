import { Tooltip } from "@/components/arc/tooltip/tooltip"
import frame from "./frame.module.css"
import { type CopyingStatus, useCopyingSwitch } from "./use-copying-status"

/** Whether copying runs, and the button that changes it: Copying pauses every account, Paused starts copying. Main asks first either way. `small` is its dot alone. */
export function CopyingButton({ copying, small }: { copying: CopyingStatus; small?: boolean }) {
  const { on, off, pending, press } = useCopyingSwitch(copying)
  return (
    <Tooltip content={[small && `${copying.text}.`, copying.title ?? copying.note, on ? "Press to pause every account." : off ? "Press to start copying." : null].filter(Boolean).join(" ")} side={small ? "right" : "top"}>
      <button type="button" className={frame.copying} data-small={small || undefined} disabled={pending || (!on && !off)} aria-busy={pending} onClick={() => void press()}>
        {copying.dot}
        <span role="status" className={small ? "sr-only" : undefined}>{copying.text}</span>
      </button>
    </Tooltip>
  )
}
