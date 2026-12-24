import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { MENU_BAR_MODES, type MenuBarMode, type PairedPhone, type SkippedCalls, type Theme, THEMES } from "../../shared/contract"

interface Saved {
  /** Settings "Fills": a macOS notification for each order sent and filled. On unless the owner turns it off. */
  fill_alerts: boolean
  /** CopyingMemory: copying was on the last time the app looked. */
  copying_was_on: boolean
  /** When copying was last seen on (saved about once a minute): while it is off, that is since when. */
  copying_seen_at: string | null
  /** Settings > General "Theme". The desk opens dark unless the owner chose otherwise. */
  theme: Theme
  /** Settings > General "Menu bar". Balance and dot unless the owner narrows or removes it. */
  menu_bar: MenuBarMode
  /** CopyTrading added itself to Login Items once; it never adds itself again after the owner removes it. */
  login_item_set: boolean
  /** CopyTrading turned "Follow the guru's stops" on once for a setup saved while it was off by default; it never does again after the owner turns it off. */
  stops_turned_on: boolean
  /** The waiting calls the owner skipped: every window and the menu bar count from this one list. */
  skipped_calls: SkippedCalls
  /** Settings > Phone. Off until the owner turns it on. */
  phone_on: boolean
  phone: PairedPhone | null
}

/** The few choices the app itself remembers, in the installation root next to `agent-access.json`. */
export class Prefs {
  private saved: Saved
  private readonly path: string

  constructor(owner: string) {
    this.path = join(owner, "preferences.json")
    let read: Partial<Saved> = {}
    try {
      if (existsSync(this.path)) read = JSON.parse(readFileSync(this.path, "utf8"))
    } catch {
      // An unreadable file is the same as none: these are only alert choices, and the defaults are safe.
    }
    this.saved = { fill_alerts: read.fill_alerts ?? true, copying_was_on: read.copying_was_on ?? false, copying_seen_at: read.copying_seen_at ?? null, theme: THEMES.find((t) => t === read.theme) ?? "dark", menu_bar: MENU_BAR_MODES.find((m) => m === read.menu_bar) ?? "balance", login_item_set: read.login_item_set ?? false, stops_turned_on: read.stops_turned_on ?? false, skipped_calls: read.skipped_calls ?? {}, phone_on: read.phone_on ?? false, phone: read.phone ?? null }
  }

  get<K extends keyof Saved>(key: K): Saved[K] {
    return this.saved[key]
  }

  set<K extends keyof Saved>(key: K, value: Saved[K]): void {
    this.saved = { ...this.saved, [key]: value }
    const temporary = `${this.path}.tmp`
    writeFileSync(temporary, JSON.stringify(this.saved), { mode: 0o600 })
    renameSync(temporary, this.path)
  }
}
