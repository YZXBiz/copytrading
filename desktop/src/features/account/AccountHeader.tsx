import type { AccountOverview } from "../../../shared/contract"
import { Badge } from "@/components/arc/badge/badge"
import desk from "@/components/desk/desk.module.css"
import { accountHue } from "@/components/desk/Faces"
import styles from "./account.module.css"
import { type AccountControl, ControlButton } from "./AccountControl"
import { COPYING_TITLE, badgeTone } from "./copying"

/** The account's name and kind, its state when it is anything but copying, Edit limits, and the page's one action: Pause buys, Resume buys, or Start copying. */
export function AccountHeader({
  account,
  accounts,
  guru,
  control,
  canEditLimits,
  onEditLimits,
}: {
  account: AccountOverview
  accounts: AccountOverview[]
  /** The guru this account copies, once the limits have loaded. */
  guru: string | null
  control: AccountControl
  canEditLimits: boolean
  onEditLimits: () => void
}) {
  const { state } = control
  return (
    <header className={desk.bar}>
      <h1 title={account.account_id}>{account.account_id}</h1>
      <span className={desk.chip} style={{ "--hue": accountHue(account.account_id, accounts) } as React.CSSProperties}>
        {account.environment === "paper" ? "Paper" : "Live"}
      </span>
      {state.word !== "copying" && (
        <Badge tone={badgeTone(state)} dot>
          {COPYING_TITLE[state.word]}
        </Badge>
      )}
      {guru && <span className={styles.about}>{`Copies ${guru}`}</span>}
      <span className={desk.space} />
      <button type="button" className={`${desk.raised} ${styles.limits}`} disabled={!canEditLimits} onClick={onEditLimits}>
        Edit limits
      </button>
      <ControlButton control={control} />
    </header>
  )
}
