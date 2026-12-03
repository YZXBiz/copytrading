import { createHash } from "node:crypto"
import type { TradingConfiguration } from "../../shared/contract"

/**
 * A saved setup is the owner's data, so a change to its shape never makes them set up again (ADR-0013).
 * Ports `app/Sources/DesktopCore/SetupUpgrade.swift`: each version step rewrites the version before it,
 * run once at launch after the engine is up, and nothing else reads an old shape.
 */

export const EARLIEST_UPGRADABLE_VERSION = 8
export const CURRENT_CONFIGURATION_VERSION = 10
const PLAYBOOK_MAX_LENGTH = 8_000
const GURU_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export type RecoveryPreference = "manual" | "automatic"

export interface UpgradeFacts {
  /** Each account's after-restart choice, from its engine record, for setups saved before v10. */
  recoveryPreferences?: Record<string, RecoveryPreference>
}

export type UpgradeFailureKind = "unreadable" | "too_old" | "too_new"

export class SetupUpgradeError extends Error {
  constructor(
    readonly kind: UpgradeFailureKind,
    message: string,
    readonly version?: number,
  ) {
    super(message)
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/** `GuruIdentity.id` / `route_keys.guru_for_channel`: deterministic guru ID from channel. */
export function channelGuruId(channelId: string, source = "discord"): string {
  return `guru-${sha256(`${source}:${channelId}`).slice(0, 8)}`
}

/** `TradingProfileBuilder.build` / `profiles.py`: sorted-key JSON SHA-256 over guru_id, display_name, playbook. */
function buildProfile(guru_id: string, display_name: string, playbook: string) {
  if (!GURU_ID_PATTERN.test(guru_id)) {
    throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
  }
  if (!display_name.trim() || [...display_name].length > 100 || [...playbook].length > PLAYBOOK_MAX_LENGTH) {
    throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
  }
  const profile_revision = sha256(JSON.stringify({ display_name, guru_id, playbook }))
  return { guru_id, display_name, playbook, profile_revision }
}

/**
 * Rebuilds every profile from `(guruID(old), display_name, playbook)` — dropping removed fields such as
 * v8's `examples` — and updates every route's `guru_id` and `profile_revision`.
 */
function rebuildProfiles(raw: Record<string, unknown>, mapGuruId: (old: string) => string): Record<string, unknown> {
  if (!Array.isArray(raw.profiles) || !Array.isArray(raw.routes)) {
    throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
  }
  const revisions = new Map<string, string>()
  const profiles = raw.profiles.map((entry) => {
    if (!isRecord(entry) || typeof entry.guru_id !== "string" || typeof entry.display_name !== "string" || typeof entry.profile_revision !== "string") {
      throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
    }
    const playbook = typeof entry.playbook === "string" ? entry.playbook : ""
    const rebuilt = buildProfile(mapGuruId(entry.guru_id), entry.display_name, playbook)
    revisions.set(entry.profile_revision, rebuilt.profile_revision)
    return rebuilt
  })
  const routes = raw.routes.map((entry) => {
    if (!isRecord(entry)) throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
    const upgraded: Record<string, unknown> = { ...entry }
    if (typeof entry.guru_id === "string") upgraded.guru_id = mapGuruId(entry.guru_id)
    if (typeof entry.profile_revision === "string") {
      const next = revisions.get(entry.profile_revision)
      if (next) upgraded.profile_revision = next
    }
    return upgraded
  })
  return { ...raw, profiles, routes }
}

/** 8 → 9: drop guru examples and recompute each profile's revision without them. */
function from8(raw: Record<string, unknown>): Record<string, unknown> {
  return rebuildProfiles(raw, (id) => id)
}

/**
 * 9 → 10: move each account's after-restart choice into its policy (`recovery_preference`, defaulting to
 * `manual`) and rename each guru to its channel-derived ID, rebuilding profile revisions to match.
 */
function from9(raw: Record<string, unknown>, facts: UpgradeFacts): Record<string, unknown> {
  if (!Array.isArray(raw.accounts) || !Array.isArray(raw.routes)) {
    throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
  }
  const prefs = facts.recoveryPreferences ?? {}
  const accounts = raw.accounts.map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string") {
      throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
    }
    const policy = isRecord(entry.policy) ? { ...entry.policy } : {}
    policy.recovery_preference = prefs[entry.id] ?? "manual"
    return { ...entry, policy }
  })
  const guruIds = new Map<string, string>()
  for (const entry of raw.routes) {
    if (!isRecord(entry) || typeof entry.guru_id !== "string" || typeof entry.channel_id !== "string") {
      throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
    }
    const source = typeof entry.source === "string" ? entry.source : "discord"
    guruIds.set(entry.guru_id, channelGuruId(entry.channel_id, source))
  }
  return rebuildProfiles({ ...raw, accounts }, (old) => guruIds.get(old) ?? old)
}

/** Upgrades a saved `configuration` JSON object from v8 or v9 to the current version (v10). */
export function upgradeConfiguration(configuration: Record<string, unknown>, facts: UpgradeFacts = {}): TradingConfiguration {
  const start = configuration.version
  if (typeof start !== "number" || !Number.isInteger(start)) {
    throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
  }
  if (start < EARLIEST_UPGRADABLE_VERSION) {
    throw new SetupUpgradeError("too_old", "The saved setup is from before CopyTrading could carry setups over.", start)
  }
  if (start > CURRENT_CONFIGURATION_VERSION) {
    throw new SetupUpgradeError("too_new", "The saved setup is from a newer CopyTrading.", start)
  }
  let raw: Record<string, unknown> = { ...configuration }
  let version = start
  while (version < CURRENT_CONFIGURATION_VERSION) {
    if (version === 8) raw = from8(raw)
    else if (version === 9) raw = from9(raw, facts)
    else throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
    version += 1
    raw.version = version
  }
  if (!isRecord(raw.source) || !isRecord(raw.provider) || !Array.isArray(raw.accounts) || !Array.isArray(raw.profiles) || !Array.isArray(raw.routes)) {
    throw new SetupUpgradeError("unreadable", "The saved setup isn't in a shape CopyTrading knows.")
  }
  return raw as unknown as TradingConfiguration
}

type EngineRequest = (operation: string, params?: Record<string, unknown>) => Promise<unknown>

/** Reads each account's recorded after-restart choice from the engine, paging through all accounts. */
export async function recordedRecoveryPreferences(request: EngineRequest): Promise<Record<string, RecoveryPreference>> {
  const preferences: Record<string, RecoveryPreference> = {}
  let before: string | undefined
  for (;;) {
    const reply = (await request("get_accounts", before ? { before_account_id: before, limit: 100 } : { limit: 100 })) as {
      accounts?: { items?: { account_id: string; recovery_preference?: RecoveryPreference }[]; next_before_account_id?: string | null }
    }
    const page = reply.accounts
    for (const item of page?.items ?? []) {
      if (item.recovery_preference === "manual" || item.recovery_preference === "automatic") {
        preferences[item.account_id] = item.recovery_preference
      }
    }
    before = page?.next_before_account_id ?? undefined
    if (!before) break
  }
  return preferences
}

export type SetupUpgradeOutcome = "current" | "upgraded" | "set_aside"

export interface UpgradeableSetup {
  olderVersion(): number | null
  setAsideBeforeUpgrades(): boolean
  upgradeOlderVersion(facts: UpgradeFacts, computeRevision: (configuration: TradingConfiguration) => Promise<string>): Promise<TradingConfiguration>
}

/**
 * Carries an earlier saved setup (v8/v9) forward to v10 once the engine is running, or sets aside a setup from
 * before upgrades existed (< v8). Mirrors `AppModel.upgradeSavedSetup` (ADR-0013).
 */
export async function upgradeSavedSetup(parts: { setup: UpgradeableSetup; request: EngineRequest }): Promise<SetupUpgradeOutcome> {
  const older = parts.setup.olderVersion()
  if (older === null) return "current"
  if (older < EARLIEST_UPGRADABLE_VERSION) {
    parts.setup.setAsideBeforeUpgrades()
    return "set_aside"
  }
  const recoveryPreferences = await recordedRecoveryPreferences(parts.request)
  await parts.setup.upgradeOlderVersion({ recoveryPreferences }, async (configuration) => {
    const reply = (await parts.request("update_account_limits", { configuration })) as { revision?: unknown }
    if (typeof reply.revision !== "string") throw new SetupUpgradeError("unreadable", "The engine did not return a setup revision.")
    return reply.revision
  })
  return "upgraded"
}
