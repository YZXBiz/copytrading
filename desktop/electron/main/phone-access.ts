import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import type { PhoneState } from "../../shared/contract"
import { PHONE_PORT, type PhoneAddress, type PhoneServer } from "./phone"
import type { Prefs } from "./prefs"
import { Refusal } from "./confirmations"

// Tailscale carries the owner's phone to this Mac: a private network of the owner's own devices, with HTTPS between them. This asks it
// where the Mac is and who owns it, then has it pass one port to the phone's server. Nothing is opened to the internet.

const TOOLS = ["/Applications/Tailscale.app/Contents/MacOS/Tailscale", "/usr/local/bin/tailscale", "/opt/homebrew/bin/tailscale"]
/** Not 443, so nothing else the owner serves from this Mac is replaced. */
const HTTPS_PORT = 8443
const RETRY_MS = 60_000

/** Runs Tailscale's own tool; `out` is everything it said, kept even when it failed or was stopped. */
export type Tool = (args: string[]) => Promise<{ ok: boolean; out: string }>

export function tailscaleTool(): Tool | null {
  const path = TOOLS.find((candidate) => existsSync(candidate))
  if (!path) return null
  return (args) => new Promise((done) => execFile(path, args, { timeout: 15_000 }, (error, stdout, stderr) => done({ ok: !error, out: `${stdout}${stderr}` })))
}

/** This Mac's name on the owner's network and the owner's account, or why there is none, in words. */
export async function whereIsThisMac(tool: Tool): Promise<PhoneAddress> {
  const { out } = await tool(["status", "--json"])
  let status: { BackendState?: string; Self?: { DNSName?: string; UserID?: number }; User?: Record<string, { LoginName?: string }> }
  try {
    status = JSON.parse(out)
  } catch {
    // Until macOS has its owner's OK for the network extension, the tool never answers and is stopped with nothing said.
    throw new Refusal("Tailscale is not ready. Open it on this Mac and finish its setup.")
  }
  if (status.BackendState !== "Running") throw new Refusal(status.BackendState === "NeedsLogin" ? "Sign in to Tailscale on this Mac." : "Tailscale is off. Turn it on on this Mac.")
  const name = status.Self?.DNSName?.replace(/\.$/, "")
  const login = status.User?.[String(status.Self?.UserID)]?.LoginName
  if (!name || !login) throw new Refusal("Tailscale has no name for this Mac yet. Try again in a minute.")
  return { host: `${name}:${HTTPS_PORT}`, login }
}

async function carry(tool: Tool): Promise<void> {
  const { ok, out } = await tool(["serve", "--bg", "--yes", `--https=${HTTPS_PORT}`, `http://127.0.0.1:${PHONE_PORT}`])
  if (ok) return
  // The first time, Tailscale wants its owner's OK in a browser and gives the page for it.
  const page = /https:\/\/login\.tailscale\.com\/\S+/.exec(out)?.[0]
  throw new Refusal(page ? `Tailscale needs your OK once. Open ${page}, allow it, then try again.` : "Tailscale could not make the connection. Try again in a minute.")
}

/** The owner's phone: whether it may reach this Mac, where, and which phone. */
export class PhoneAccess {
  private address: PhoneAddress | null = null
  private problem: string | null = null
  private code: PhoneState["code"] = null
  private retry: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly prefs: Pick<Prefs, "get" | "set">,
    private readonly server: Pick<PhoneServer, "start" | "stop" | "newCode" | "forget">,
    private readonly tool: () => Tool | null = tailscaleTool,
  ) {}

  state(): PhoneState {
    const paired = this.prefs.get("phone")
    if (this.code && (paired || Date.now() > this.code.until)) this.code = null
    return { on: this.prefs.get("phone_on"), url: this.address && `https://${this.address.host}`, code: this.code, paired_at: paired?.paired_at ?? null, problem: this.problem }
  }

  /** Opens the connection if the owner turned it on. Tailscale may still be starting, so it looks again each minute until it works. */
  async start(): Promise<void> {
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    if (!this.prefs.get("phone_on")) return
    try {
      const tool = this.tool()
      if (!tool) throw new Refusal("Tailscale is not on this Mac. Get it free from tailscale.com, sign in, then come back.")
      const address = await whereIsThisMac(tool)
      await this.server.start(address)
      await carry(tool)
      this.address = address
      this.problem = null
    } catch (error) {
      await this.server.stop()
      this.address = null
      this.problem = error instanceof Refusal ? error.message : "The phone connection could not start. Quit and reopen CopyTrading."
      this.retry = setTimeout(() => void this.start(), RETRY_MS)
    }
  }

  async set(on: boolean): Promise<PhoneState> {
    this.prefs.set("phone_on", on)
    if (on) await this.start()
    else {
      await this.stop()
      this.code = null
      this.address = this.problem = null
      await this.tool()?.(["serve", `--https=${HTTPS_PORT}`, "off"])
    }
    return this.state()
  }

  /** A code to type on a phone. Pairing it replaces the phone before. */
  newCode(): PhoneState {
    if (!this.address) throw new Refusal(this.problem ?? "Turn this on first.")
    this.server.forget()
    this.code = this.server.newCode()
    return this.state()
  }

  forget(): PhoneState {
    this.server.forget()
    this.code = null
    return this.state()
  }

  async stop(): Promise<void> {
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    await this.server.stop()
  }
}
