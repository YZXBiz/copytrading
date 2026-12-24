import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { request as ask } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { PairedPhone } from "../shared/contract"
import { PHONE_ACTS, PHONE_READS, PhoneServer } from "../electron/main/phone"

const HOST = "mac.example.ts.net"
const OWNER = "owner@example.com"
let server: PhoneServer | null = null
afterEach(async () => {
  vi.useRealTimers()
  await server?.stop()
})

async function open() {
  const files = mkdtempSync(join(tmpdir(), "ct-phone-"))
  mkdirSync(join(files, "assets"))
  writeFileSync(join(files, "index.html"), "<title>CopyTrading</title>")
  writeFileSync(join(files, "..", "ct-outside.html"), "outside")
  let phone: PairedPhone | null = null
  const placed: unknown[] = []
  const api = (confirm: (text: string) => Promise<boolean>) => ({
    read: async (name: unknown) => ({ ok: true as const, value: `read ${String(name)}` }),
    act: async (name: unknown, params: unknown) => {
      if (!(await confirm(`${String(name)}?\n\nThis is real money.`))) return { ok: false as const, error: "Cancelled.", cancelled: true as const }
      placed.push(params)
      return { ok: true as const, value: "placed" }
    },
  })
  const onPaired = vi.fn()
  server = new PhoneServer({
    files,
    api,
    state: () => ({ state: "running" }),
    picture: () => new Response("picture"),
    logo: () => new Response("logo"),
    paired: { get: () => phone, set: (next) => void (phone = next) },
    onPaired,
  })
  await server.start({ host: HOST, login: OWNER }, 0)

  let cookie = ""
  /** As Tailscale would bring it: its name for this Mac, and the account that asks. */
  const go = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; text: string; json: () => any; setCookie: string }>((resolve, reject) => {
      const all = { host: HOST, "tailscale-user-login": OWNER, ...(method === "POST" ? { origin: `https://${HOST}`, "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }
      const request = ask({ host: "127.0.0.1", port: server!.port!, method, path, headers: all }, (response) => {
        let text = ""
        response.on("data", (part) => (text += part))
        response.on("end", () => resolve({ status: response.statusCode!, text, json: () => JSON.parse(text), setCookie: String(response.headers["set-cookie"] ?? "") }))
      })
      request.on("error", reject)
      request.end(body === undefined ? undefined : JSON.stringify(body))
    })
  const pair = async (code = server!.newCode().code) => {
    const answer = await go("POST", "/api/pair", { code })
    if (answer.json().ok) cookie = answer.setCookie.split(";")[0]!
    return answer
  }
  return { go, pair, placed, onPaired, phone: () => phone, forgetCookie: () => (cookie = "") }
}

describe("who may ask", () => {
  it("answers only this Mac's own name, the owner's own account, and pages it served itself", async () => {
    const { go, pair } = await open()
    await pair()
    expect((await go("GET", "/")).status).toBe(200)
    expect((await go("GET", "/", undefined, { host: "evil.example" })).status).toBe(403)
    expect((await go("GET", "/", undefined, { host: "127.0.0.1:47615" })).status).toBe(403)
    expect((await go("GET", "/", undefined, { "tailscale-user-login": "friend@example.com" })).status).toBe(403)
    expect((await go("POST", "/api/read", { name: "getAccounts" }, { origin: "https://evil.example" })).status).toBe(403)
    expect((await go("POST", "/api/read", { name: "getAccounts" })).json()).toEqual({ ok: true, value: "read getAccounts" })
  })

  it("tells an unpaired phone nothing, and places nothing for it", async () => {
    const { go, placed } = await open()
    for (const [method, path] of [["POST", "/api/read"], ["POST", "/api/act"], ["POST", "/api/answer"], ["GET", "/api/events"], ["GET", "/picture/x"], ["GET", "/logo/NVDA"]] as const) {
      expect((await go(method, path, method === "POST" ? { name: "getAccounts" } : undefined)).status).toBe(401)
      expect((await go(method, path, method === "POST" ? { name: "getAccounts" } : undefined, { cookie: "__Host-copytrading=guess" })).status).toBe(401)
    }
    expect(placed).toEqual([])
  })

  it("says which run of the app it is, so a page left open through a restart loads again", async () => {
    const { pair } = await open()
    const cookie = (await pair()).setCookie.split(";")[0]!
    const first = await new Promise<string>((resolve, reject) => {
      const request = ask({ host: "127.0.0.1", port: server!.port!, path: "/api/events", headers: { host: HOST, "tailscale-user-login": OWNER, cookie } }, (response) => {
        let text = ""
        response.on("data", (part) => {
          text += part
          if (!text.includes("event: state")) return
          request.destroy()
          resolve(text)
        })
      })
      request.on("error", reject)
      request.end()
    })
    expect(first).toMatch(/^event: run\ndata: "[\w-]{36}"\n\nevent: state\ndata: \{"state":"running"\}\n\n$/)
  })

  it("lets the phone hear every twenty seconds that the line is alive", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
    const { pair } = await open()
    const cookie = (await pair()).setCookie.split(";")[0]!
    const beat = new Promise<string>((resolve, reject) => {
      const request = ask({ host: "127.0.0.1", port: server!.port!, path: "/api/events", headers: { host: HOST, "tailscale-user-login": OWNER, cookie } }, (response) => {
        let text = ""
        response.on("data", (part) => {
          text += part
          if (text.includes("event: state") && !text.includes("event: beat")) return void vi.advanceTimersByTime(20_000)
          request.destroy()
          resolve(text)
        })
      })
      request.on("error", reject)
      request.end()
    })
    expect(await beat).toContain("event: beat\ndata: null\n\n")
  })

  it("never serves a file outside the pages", async () => {
    const { go } = await open()
    for (const path of ["/../ct-outside.html", "/%2e%2e/ct-outside.html", "/..%2fct-outside.html", "/missing.html"]) expect((await go("GET", path)).status).toBe(404)
  })
})

describe("pairing", () => {
  it("takes the code once, keeps only a hash of the phone's key, and tells the Mac", async () => {
    const { pair, phone, onPaired, forgetCookie } = await open()
    const { code } = server!.newCode()
    const answer = await pair(code)
    expect(answer.setCookie).toMatch(/^__Host-copytrading=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=\d+$/)
    expect(JSON.stringify(phone())).not.toContain(answer.setCookie.split(/[=;]/)[1])
    expect(onPaired).toHaveBeenCalledOnce()
    forgetCookie()
    expect((await pair(code)).json().ok).toBe(false)
  })

  it("ends a code after five wrong tries, or five minutes", async () => {
    const { pair } = await open()
    const { code } = server!.newCode()
    const wrong = code === "00000000" ? "00000001" : "00000000"
    for (let i = 0; i < 5; i++) expect((await pair(wrong)).json().ok).toBe(false)
    expect((await pair(code)).json().ok).toBe(false)
    const late = server!.newCode().code
    vi.useFakeTimers({ now: Date.now() + 6 * 60_000, toFake: ["Date"] })
    expect((await pair(late)).json().ok).toBe(false)
  })

  it("lets only the newest phone in, and none once forgotten", async () => {
    const first = await open()
    const old = (await first.pair()).setCookie.split(";")[0]!
    await first.pair()
    expect((await first.go("POST", "/api/read", { name: "getAccounts" }, { cookie: old })).status).toBe(401)
    expect((await first.go("POST", "/api/read", { name: "getAccounts" })).status).toBe(200)
    server!.forget()
    expect((await first.go("POST", "/api/read", { name: "getAccounts" })).status).toBe(401)
  })
})

describe("orders from the phone", () => {
  it("asks in the Mac's words, and places only after yes", async () => {
    const { go, pair, placed } = await open()
    await pair()
    const params = { commands: [1] }
    const asked = (await go("POST", "/api/act", { name: "confirmManualOrders", params })).json()
    expect(asked.confirm.text).toBe("confirmManualOrders?\n\nThis is real money.")
    expect(placed).toEqual([])
    expect((await go("POST", "/api/answer", { id: asked.confirm.id, yes: true })).json()).toEqual({ result: { ok: true, value: "placed" } })
    expect(placed).toEqual([params])
    // The same yes again answers nothing.
    expect((await go("POST", "/api/answer", { id: asked.confirm.id, yes: true })).json().result.ok).toBe(false)
    expect(placed).toHaveLength(1)
  })

  it("places nothing for a no, for anything but a plain yes, or once the server stops", async () => {
    const { go, pair, placed } = await open()
    await pair()
    for (const yes of [false, "true", 1, undefined]) {
      const { confirm } = (await go("POST", "/api/act", { name: "confirmManualOrders" })).json()
      expect((await go("POST", "/api/answer", { id: confirm.id, yes })).json().result).toMatchObject({ ok: false, cancelled: true })
    }
    await go("POST", "/api/act", { name: "confirmManualOrders" })
    await server!.stop()
    expect(placed).toEqual([])
  })

  it("does only what a phone is for", async () => {
    const { go, pair, placed } = await open()
    await pair()
    for (const name of ["setSecrets", "startTrading", "applyChanges", "updateAccountLimits", "saveSetup", "setAgentAccess", "approveProposal", "activateRestore", "createBackup", "nonsense"]) {
      expect((await go("POST", "/api/act", { name })).json()).toEqual({ result: { ok: false, error: "This is done on your Mac." } })
    }
    for (const name of ["getSecretStatus", "readDiagnostics", "getAgentAudit"]) expect((await go("POST", "/api/read", { name })).json().ok).toBe(false)
    expect(placed).toEqual([])
    expect([...PHONE_ACTS, ...PHONE_READS].filter((name) => /secret|restore|backup|agent|proposal|limits$/i.test(name))).toEqual(["getLimits"])
  })
})
