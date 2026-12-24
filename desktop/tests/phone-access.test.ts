import { spawn } from "node:child_process"
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { HOLD, PhoneAccess, type Tool, toolAt } from "../electron/main/phone-access"
import { Prefs } from "../electron/main/prefs"

const RUNNING = { BackendState: "Running", Self: { DNSName: "mac.example.ts.net.", UserID: 7 }, User: { "7": { LoginName: "owner@example.com" }, "8": { LoginName: "friend@example.com" } } }

function open({ status = RUNNING as unknown, serve = { ok: true, out: "" }, installed = true } = {}) {
  const prefs = new Prefs(mkdtempSync(join(tmpdir(), "ct-phone-")))
  const asked: string[] = []
  const is = { status, serve, installed, answer: Promise.resolve(), lost: () => {} }
  const tool: Tool = {
    ask: async (args) => {
      asked.push(args.join(" "))
      await is.answer
      return typeof is.status === "string" ? is.status : JSON.stringify(is.status)
    },
    hold: async (args, lost) => {
      asked.push(args.join(" "))
      is.lost = lost
      return { up: is.serve.ok, out: is.serve.out, end: async () => void asked.push("ended") }
    },
  }
  const server = { start: vi.fn(async () => {}), stop: vi.fn(async () => void asked.push("closed")), newCode: () => ({ code: "12345678", until: Date.now() + 1000 }), forget: vi.fn(() => prefs.set("phone", null)) }
  return { phone: new PhoneAccess(prefs, server, () => (is.installed ? tool : null)), prefs, server, asked, is }
}

afterEach(() => vi.useRealTimers())

describe("the owner's phone", () => {
  it("opens nothing until the owner turns it on", async () => {
    const { phone, server, asked } = open()
    await phone.start()
    expect([server.start.mock.calls.length, asked]).toEqual([0, ["closed"]])
    expect(phone.state()).toEqual({ on: false, url: null, code: null, paired_at: null, problem: null })
    expect(() => phone.newCode()).toThrow("Turn this on first.")
  })

  it("lets only the account that owns this Mac ask, and passes one port to the app", async () => {
    const { phone, server, asked } = open()
    expect(await phone.set(true)).toMatchObject({ on: true, url: "https://mac.example.ts.net:8443", problem: null })
    expect(server.start).toHaveBeenCalledWith({ host: "mac.example.ts.net:8443", login: "owner@example.com" })
    // Never --bg: that would stay behind when the app is closed.
    expect(asked).toEqual(["closed", "status --json", "serve --yes --https=8443 http://127.0.0.1:47615"])
    expect(phone.newCode().code?.code).toBe("12345678")
    await phone.set(false)
    // First nothing is passed on any more, then the port is given up.
    expect(asked.slice(-2)).toEqual(["ended", "closed"])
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

  it("opens nothing when it was turned off while Tailscale was still answering", async () => {
    const { phone, server, asked, is } = open()
    const answered = Promise.withResolvers<void>()
    is.answer = answered.promise
    const turning = phone.set(true)
    await vi.waitFor(() => expect(asked).toContain("status --json"))
    await phone.set(false)
    answered.resolve()
    await turning
    expect(server.start).not.toHaveBeenCalled()
    expect(phone.state()).toMatchObject({ on: false, url: null, problem: null })
  })

  it("closes the port and tries again when Tailscale stops passing the phone on", async () => {
    vi.useFakeTimers()
    const { phone, server, asked, is } = open()
    await phone.set(true)
    is.lost()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked.at(-1)).toBe("closed")
    expect(phone.state()).toMatchObject({ url: null, problem: "Tailscale stopped passing your phone on. Trying again." })
    await vi.advanceTimersByTimeAsync(5000)
    expect(server.start).toHaveBeenCalledTimes(2)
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

describe("what is held open for the phone", () => {
  /** A stand-in for Tailscale's tool: says its process id and that it is up, then stays. */
  const standIn = (says: string) => {
    const path = join(mkdtempSync(join(tmpdir(), "ct-tool-")), "tool")
    writeFileSync(path, `#!/bin/sh\necho "pid $$ $*"\necho "${says}"\nexec sleep 60\n`)
    chmodSync(path, 0o755)
    return path
  }
  const pidIn = (out: string) => Number(/pid (\d+)/.exec(out)![1])
  const runs = (pid: number) => {
    try {
      return process.kill(pid, 0)
    } catch {
      return false
    }
  }

  it("ends when it is told to, and does not call that a loss", async () => {
    const lost = vi.fn()
    const { up, out, end } = await toolAt(standIn("Available within your tailnet:")).hold(["serve", "a b"], lost)
    expect([up, out.includes("serve a b"), runs(pidIn(out))]).toEqual([true, true, true])
    await end()
    expect([runs(pidIn(out)), lost.mock.calls.length]).toEqual([false, 0])
  })

  it("says so when it ends by itself", async () => {
    const lost = vi.fn()
    const { out } = await toolAt(standIn("Available within your tailnet:")).hold([], lost)
    process.kill(pidIn(out))
    await vi.waitFor(() => expect(lost).toHaveBeenCalledOnce())
  })

  it("gives up at once, with the page, when Tailscale wants its owner's OK", async () => {
    const { up, out } = await toolAt(standIn("To enable, visit: https://login.tailscale.com/f/serve?node=abc")).hold([], () => {})
    expect([up, out.includes("https://login.tailscale.com/f/serve?node=abc")]).toEqual([false, true])
    await vi.waitFor(() => expect(runs(pidIn(out))).toBe(false))
  })

  it("ends with the app even when the app is killed", async () => {
    const app = spawn(process.execPath, ["-e", `const c = require("node:child_process").spawn("/bin/sh", ["-c", ${JSON.stringify(HOLD)}, "sh", ${JSON.stringify(standIn("up"))}], { stdio: "pipe" }); c.stdout.pipe(process.stdout); setInterval(() => {}, 1000)`])
    const out = await new Promise<string>((said) => {
      let all = ""
      app.stdout.on("data", (part) => (all += part).includes("up") && said(all))
    })
    expect(runs(pidIn(out))).toBe(true)
    app.kill("SIGKILL")
    await vi.waitFor(() => expect(runs(pidIn(out))).toBe(false), 5000)
  })
})
