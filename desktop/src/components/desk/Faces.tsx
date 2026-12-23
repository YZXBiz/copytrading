import type { AccountOverview } from "../../../shared/contract"
import styles from "./desk.module.css"

// Who is speaking: a guru as a round face, an account as a square tile, each with its first letter.

/** Told apart by lightness as much as by hue, and none of them a gain, a loss or a call. */
const HUES = ["#6fb1f5", "#e5b84f", "#7fd0c7", "#c9a58a", "#a9b7c9"]

/** An account's colour, by its place in the setup, so it is the same everywhere in the window. */
export const accountHue = (id: string, accounts: Pick<AccountOverview, "account_id">[]) => HUES[Math.max(0, accounts.findIndex((a) => a.account_id === id)) % HUES.length]!

const first = (name: string) => [...name.trim()][0]?.toUpperCase() ?? "?"

export function AccountTile({ id, accounts, size = 28 }: { id: string; accounts: Pick<AccountOverview, "account_id">[]; size?: number }) {
  return (
    <span className={styles.tile} style={{ width: size, height: size, borderRadius: size > 20 ? 8 : 5, "--hue": accountHue(id, accounts) } as React.CSSProperties} aria-hidden="true">
      {first(id)}
    </span>
  )
}

export function GuruFace({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span className={styles.face} style={{ width: size, height: size }} aria-hidden="true">
      {first(name)}
    </span>
  )
}
