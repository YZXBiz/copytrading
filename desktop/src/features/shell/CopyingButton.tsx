import { Tooltip } from "@/components/arc/tooltip/tooltip"
import frame from "./frame.module.css"
import { type CopyingStatus, useCopyingSwitch } from "./use-copying-status"

/** Whether copying runs, and the button that changes it: Copying pauses every account, Paused starts copying. Main asks first either way. */
export function CopyingButton({ copying, side = "top" }: { copying: CopyingStatus; side?: "top" | "bottom" }) {
  const { on, off, pending, press } = useCopyingSwitch(copying)
  return (
    <Tooltip content={[copying.title ?? copying.note, on ? "Press to pause every account." : off ? "Press to start copying." : null].filter(Boolean).join(" ")} side={side}>
      <button type="button" className={frame.copying} disabled={pending || (!on && !off)} aria-busy={pending} onClick={() => void press()}>
        {copying.dot}
        <span role="status">{copying.text}</span>
      </button>
    </Tooltip>
  )
}
