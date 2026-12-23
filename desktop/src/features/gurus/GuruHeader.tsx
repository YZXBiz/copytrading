import { Badge, type BadgeTone } from "@/components/arc/badge/badge"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import desk from "@/components/desk/desk.module.css"
import { GuruFace } from "@/components/desk/Faces"
import { navigate } from "@/features/shell/route"
import type { Guru } from "./model"
import styles from "./gurus.module.css"

export interface Copying {
  title: string
  tone: BadgeTone
  /** Why it is not plainly copying, when it is not. */
  detail: string | null
}

/** The guru's name with whether they are being copied, the account the figures are for, and their sheet in Connections. */
export function GuruHeader({ guru, accountId, onAccountChange, copying, live }: { guru: Guru; accountId: string; onAccountChange: (id: string) => void; copying: Copying | null; live: boolean }) {
  return (
    <header className={desk.bar}>
      <GuruFace name={guru.name} size={20} />
      <h1>{guru.name}</h1>
      {copying && copying.title !== "Copying" && (
        <Badge tone={copying.tone} dot>
          {copying.title}
        </Badge>
      )}
      <span className={styles.about} title={copying?.detail ?? undefined}>
        {accountId && `${copying?.title === "Copying" ? "Copying into" : "into"} ${accountId}${live ? ", live" : ""}`}
      </span>
      <span className={desk.space} />
      {guru.accounts.length > 1 && <SegmentedControl className={desk.track} label="Account" value={accountId} onValueChange={onAccountChange} options={guru.accounts.map((a) => ({ value: a.id, label: a.id }))} />}
      {/* Their sheet in Connections, where Remove guru (with its own confirmation) or unticking an account stops the copying. */}
      <button type="button" className={desk.raised} onClick={() => navigate("settings", "connections", `guru:${guru.setupIndex}`)}>
        Edit
      </button>
    </header>
  )
}
