import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Prefs } from "../electron/main/prefs"
import { SETUP_FILE, SetupFile } from "../electron/main/setup-file"
import { turnStopsOnOnce } from "../electron/main/stops-default"

const FIXTURE = join(__dirname, "fixtures", SETUP_FILE)
const REVISION = "b".repeat(64)
const dirs: string[] = []
const stopsOf = (dir: string): unknown[] =>
  JSON.parse(readFileSync(join(dir, SETUP_FILE), "utf8")).configuration.accounts.map((account: { policy: { follow_stops?: boolean } }) => account.policy.follow_stops)

function installation(change?: (file: { configuration: { accounts: { policy: Record<string, unknown> }[] } }) => void) {
  const dir = mkdtempSync(join(tmpdir(), "stops-default-"))
  dirs.push(dir)
  if (change) {
    const file = JSON.parse(readFileSync(FIXTURE, "utf8"))
    change(file)
    writeFileSync(join(dir, SETUP_FILE), JSON.stringify(file))
  }
  const request = vi.fn(async () => ({ revision: REVISION }))
  return { dir, setup: new SetupFile(dir), prefs: new Prefs(dir), request }
}

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))

describe("turnStopsOnOnce", () => {
  it("turns stops on for a setup saved while they were off by default, through the engine", async () => {
    const parts = installation((file) => {
      for (const account of file.configuration.accounts) delete account.policy.follow_stops
      file.configuration.accounts[0]!.policy.follow_stops = false
    })
    await turnStopsOnOnce(parts)
    expect(stopsOf(parts.dir).every((on) => on === true)).toBe(true)
    expect(parts.setup.load()!.revision).toBe(REVISION)
    expect(parts.request).toHaveBeenCalledWith("update_account_limits", expect.anything())
  })

  it("never turns them back on after the owner turns them off", async () => {
    const parts = installation((file) => {
      for (const account of file.configuration.accounts) account.policy.follow_stops = false
    })
    await turnStopsOnOnce(parts)
    const off = parts.setup.load()!.configuration
    parts.setup.saveLimits({ ...off, accounts: off.accounts.map((account) => ({ ...account, policy: { ...account.policy, follow_stops: false } })) }, REVISION)
    await turnStopsOnOnce({ ...parts, prefs: new Prefs(parts.dir) }) // the next launch reads the saved choice
    expect(stopsOf(parts.dir).every((on) => on === false)).toBe(true)
    expect(parts.request).toHaveBeenCalledTimes(1)
  })

  it("has nothing to turn on before the first setup, and leaves that setup's choice alone", async () => {
    const parts = installation()
    await turnStopsOnOnce(parts)
    expect(parts.request).not.toHaveBeenCalled()
    copyFileSync(FIXTURE, join(parts.dir, SETUP_FILE))
    const before = stopsOf(parts.dir)
    await turnStopsOnOnce(parts)
    expect(stopsOf(parts.dir)).toEqual(before)
  })

  it("tries again at the next launch when the engine refuses", async () => {
    const parts = installation((file) => {
      for (const account of file.configuration.accounts) account.policy.follow_stops = false
    })
    parts.request.mockRejectedValueOnce(new Error("busy"))
    await expect(turnStopsOnOnce(parts)).rejects.toThrow("busy")
    await turnStopsOnOnce(parts)
    expect(stopsOf(parts.dir).every((on) => on === true)).toBe(true)
  })
})
