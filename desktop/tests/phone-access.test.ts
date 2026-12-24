import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PhoneAccess, type Tool } from "../electron/main/phone-access"
import { Prefs } from "../electron/main/prefs"

const RUNNING = { BackendState: "Running", Self: { DNSName: "mac.example.ts.net.", UserID: 7 }, User: { "7": { LoginName: "owner@example.com" }, "8": { LoginName: "friend@example.com" } } }

function open({ status = RUNNING as unknown, serve = { ok: true, out: "" }, installed = true } = {}) {
  const prefs = new Prefs(mkdtempSync(join(tmpdir(), "ct-phone-")))
  const asked: string[] = []
  const is = { status, serve, installed }
  const tool: Tool = async (args) => {
    asked.push(args.join(" "))
    return args[0] === "status" ? { ok: true, out: typeof is.status === "string" ? is.status : JSON.stringify(is.status) } : is.serve
  }
  const server = { start: vi.fn(async () => {}), stop: vi.fn(async () => {}), newCode: () => ({ code: "12345678", until: Date.now() + 1000 }), forget: vi.fn(() => prefs.set("phone", null)) }
  return { phone: new PhoneAccess(prefs, server, () => (is.installed ? tool : null)), prefs, server, asked, is }
}

afterEach(() => vi.useRealTimers())

describe("the owner's phone", () => {
  it("opens nothing until the owner turns it on", async () => {
    const { phone, server, asked } = open()
    await phone.start()
    expect([server.start.mock.calls.length, asked]).toEqual([0, []])
    expect(phone.state()).toEqual({ on: false, url: null, code: null, paired_at: null, problem: null })
    expect(() => phone.newCode()).toThrow("Turn this on first.")
  })

  it("lets only the account that owns this Mac ask, and passes one port to the app", async () => {
    const { phone, server, asked } = open()
    expect(await phone.set(true)).toMatchObject({ on: true, url: "https://mac.example.ts.net:8443", problem: null })
    expect(server.start).toHaveBeenCalledWith({ host: "mac.example.ts.net:8443", login: "owner@example.com" })
    expect(asked).toEqual(["status --json", "serve --bg --yes --https=8443 http://127.0.0.1:47615"])
    expect(phone.newCode().code?.code).toBe("12345678")
    await phone.set(false)
    expect(asked.at(-1)).toBe("serve --https=8443 off")
    expect(phone.state()).toMatchObject({ on: false, url: null, code: null })
  })

  it("says what to do when Tailscale is missing, signed out, off, or wants the owner's OK", async () => {
    const words = async (options: Parameters<typeof open>[0]) => {
      const { phone, server } = open(options)
      const { url, problem } = await phone.set(true)
      expect([url, server.stop.mock.calls.length > 0]).toEqual([null, true])
      await phone.stop()
      return problem
    }
    expect(await words({ installed: false })).toContain("Tailscale is not on this Mac")
    expect(await words({ status: { BackendState: "NeedsLogin" } })).toBe("Sign in to Tailscale on this Mac.")
    expect(await words({ status: { BackendState: "Stopped" } })).toContain("Tailscale is off")
    expect(await words({ status: "failed to connect to local Tailscale service" })).toContain("Tailscale is not ready")
    expect(await words({ status: "" })).toContain("Tailscale is not ready")
    expect(await words({ status: { ...RUNNING, User: {} } })).toContain("no name for this Mac")
    expect(await words({ serve: { ok: false, out: "Serve is not enabled on your tailnet.\nTo enable, visit:\n\n https://login.tailscale.com/f/serve?node=abc\n" } })).toContain("Open https://login.tailscale.com/f/serve?node=abc, allow it")
  })

  it("connects by itself once Tailscale comes up", async () => {
    vi.useFakeTimers()
    const { phone, is } = open({ status: { BackendState: "Stopped" } })
    await phone.set(true)
    is.status = RUNNING
    await vi.advanceTimersByTimeAsync(60_000)
    expect(phone.state()).toMatchObject({ url: "https://mac.example.ts.net:8443", problem: null })
  })

  it("ends the code on time, and when a phone has used it", async () => {
    const { phone, prefs } = open()
    await phone.set(true)
    phone.newCode()
    vi.useFakeTimers({ now: Date.now() + 5000, toFake: ["Date"] })
    expect(phone.state().code).toBeNull()
    phone.newCode()
    prefs.set("phone", { key_sha256: "x", paired_at: "2026-11-03T15:20:00Z" })
    expect(phone.state()).toMatchObject({ code: null, paired_at: "2026-11-03T15:20:00Z" })
    expect(phone.forget().paired_at).toBeNull()
  })
})
