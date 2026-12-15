import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { SET_ASIDE_FILE, SETUP_FILE, SetupFile } from "../electron/main/setup-file"
import { SetupUpgradeError, channelGuruId, upgradeConfiguration, upgradeSavedSetup } from "../electron/main/setup-upgrade"

const dirs: string[] = []
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), "setup-upgrade-"))
  dirs.push(dir)
  return dir
}

const SECRET_REVISION = "6B1C0F52-6E8B-4C5D-9A1E-2F7D3B8A4C90"
const OLD_REVISION = "a".repeat(64)
const NEW_REVISION = "e".repeat(64)

function v8Configuration() {
  return {
    version: 8,
    source: { channel_ids: ["1517754775674949742"], author_ids: [] },
    provider: { name: "deepseek", model: "deepseek-flash" },
    accounts: [
      {
        id: "zhap-account-2",
        environment: "paper",
        policy: {
          max_order_usd: "200",
          max_symbol_usd: "1000",
          max_total_usd: "3000",
          daily_loss_cap_usd: "250",
          max_entries_per_day: 30,
          max_signal_age_seconds: 120,
          order_timeout_seconds: 60,
          poll_seconds: 2,
          extended_hours: true,
          overnight: true,
          copy_exits: true,
          approve_orders: false,
          max_above_signal_pct: "1",
          max_below_signal_pct: "1",
        },
      },
    ],
    profiles: [
      {
        guru_id: "random-old-guru-id",
        display_name: "赵哥",
        playbook: "加了 means buy",
        examples: [{ post: "100加了nvda", reading: "buy NVDA" }],
        profile_revision: "1".repeat(64),
      },
    ],
    routes: [
      {
        source: "discord",
        channel_id: "1517754775674949742",
        guru_id: "random-old-guru-id",
        profile_revision: "1".repeat(64),
        connections: [{ account_id: "zhap-account-2", full_position_usd: "1000" }],
        repeat_window_minutes: 10,
      },
    ],
  }
}

describe("SetupUpgrade (ADR-0013)", () => {
  it("upgrades a beta.5 (v8) setup to v10, dropping examples, deriving channel guru IDs, and keeping keys", async () => {
    const dir = folder()
    const file = new SetupFile(dir)
    writeFileSync(
      join(dir, SETUP_FILE),
      JSON.stringify({ version: 1, configuration: v8Configuration(), revision: OLD_REVISION, secretRevision: SECRET_REVISION }),
    )

    expect(file.olderVersion()).toBe(8)
    expect(file.setAsideBeforeUpgrades()).toBe(false)
    expect(() => file.load()).toThrow(/earlier version \(8\)/)

    const outcome = await upgradeSavedSetup({
      setup: file,
      request: async (op, params) => {
        if (op === "get_accounts") {
          return { accounts: { items: [{ account_id: "zhap-account-2", recovery_preference: "automatic" }], next_before_account_id: null } }
        }
        if (op === "update_account_limits") {
          expect((params?.configuration as { version: number }).version).toBe(10)
          return { revision: NEW_REVISION }
        }
        throw new Error(`unexpected op ${op}`)
      },
    })

    expect(outcome).toBe("upgraded")
    expect(file.olderVersion()).toBeNull()

    const loaded = file.load()!
    expect(loaded.revision).toBe(NEW_REVISION)
    expect(loaded.secretRevision).toBe(SECRET_REVISION)
    expect(loaded.configuration.version).toBe(10)
    expect(loaded.configuration.accounts[0]!.policy.recovery_preference).toBe("automatic")
    expect(loaded.configuration.accounts[0]!.policy.max_signal_age_seconds).toBe(120)

    const expectedGuruId = channelGuruId("1517754775674949742")
    expect(expectedGuruId).toBe("guru-3909e2aa")
    expect(loaded.configuration.profiles[0]).toMatchObject({
      guru_id: expectedGuruId,
      display_name: "赵哥",
      playbook: "加了 means buy",
    })
    expect(loaded.configuration.profiles[0]).not.toHaveProperty("examples")
    expect(loaded.configuration.routes[0]!.guru_id).toBe(expectedGuruId)
    expect(loaded.configuration.routes[0]!.profile_revision).toBe(loaded.configuration.profiles[0]!.profile_revision)

    const onDisk = readFileSync(join(dir, SETUP_FILE), "utf8")
    expect(onDisk).not.toContain("examples")
  })

  it("defaults accounts with no recorded recovery preference to manual during v9 → v10", () => {
    const v9 = {
      ...v8Configuration(),
      version: 9,
      profiles: [{ guru_id: "old", display_name: "Zhao", playbook: "", profile_revision: "2".repeat(64) }],
      routes: [
        {
          source: "discord",
          channel_id: "1517754775674949742",
          guru_id: "old",
          profile_revision: "2".repeat(64),
          connections: [{ account_id: "zhap-account-2", full_position_usd: "1000" }],
          repeat_window_minutes: 10,
        },
      ],
    }
    const upgraded = upgradeConfiguration(v9)
    expect(upgraded.version).toBe(10)
    expect(upgraded.accounts[0]!.policy.recovery_preference).toBe("manual")
    expect(upgraded.routes[0]!.guru_id).toBe("guru-3909e2aa")
  })

  it("moves setups older than v8 aside instead of deleting them", async () => {
    const dir = folder()
    const file = new SetupFile(dir)
    const raw = JSON.stringify({ version: 1, configuration: { version: 7 }, revision: OLD_REVISION, secretRevision: SECRET_REVISION })
    writeFileSync(join(dir, SETUP_FILE), raw)

    expect(file.olderVersion()).toBe(7)
    const outcome = await upgradeSavedSetup({
      setup: file,
      request: async () => {
        throw new Error("should not call engine for v7")
      },
    })
    expect(outcome).toBe("set_aside")
    expect(file.load()).toBeNull()
    expect(existsSync(join(dir, SET_ASIDE_FILE))).toBe(true)
    expect(readFileSync(join(dir, SET_ASIDE_FILE), "utf8")).toBe(raw)
  })

  it("rejects versions outside 8..10 and malformed shapes", () => {
    expect(() => upgradeConfiguration({ version: 7 })).toThrow(SetupUpgradeError)
    expect(() => upgradeConfiguration({ version: 11 })).toThrow(SetupUpgradeError)
    expect(() => upgradeConfiguration({ version: 9, accounts: "none", routes: [] })).toThrow(SetupUpgradeError)
  })

  it("refuses to upgrade a file that still has a pending activation", async () => {
    const dir = folder()
    const file = new SetupFile(dir)
    writeFileSync(
      join(dir, SETUP_FILE),
      JSON.stringify({
        version: 1,
        configuration: v8Configuration(),
        revision: OLD_REVISION,
        secretRevision: SECRET_REVISION,
        pendingActivation: { activationID: "9d3f2c1a-0000-4000-8000-000000000001", candidateRevision: OLD_REVISION },
      }),
    )
    await expect(file.upgradeOlderVersion({}, async () => NEW_REVISION)).rejects.toThrow(/waiting/)
  })

  it("says why an earlier setup could not be carried over, and keeps the file as it was", async () => {
    const dir = folder()
    const file = new SetupFile(dir)
    const raw = JSON.stringify({ version: 1, configuration: v8Configuration(), revision: OLD_REVISION, secretRevision: SECRET_REVISION })
    writeFileSync(join(dir, SETUP_FILE), raw)
    expect(() => file.load()).toThrow(/has not been upgraded/)
    await expect(
      file.upgradeOlderVersion({}, async () => {
        throw new Error("Two gurus share one ID.")
      }),
    ).rejects.toThrow()
    expect(() => file.load()).toThrow("could not be carried over: Two gurus share one ID.")
    expect(readFileSync(join(dir, SETUP_FILE), "utf8")).toBe(raw)
  })
})
