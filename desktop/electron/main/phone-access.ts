import { execFile, spawn } from "node:child_process"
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
const SOON_MS = 5_000

/** How long Tailscale gets to answer. */
const ANSWER_MS = 15_000
/** Where Tailscale asks its owner's OK the first time. The space after it: the whole address has arrived. */
const OK_PAGE = /https:\/\/login\.tailscale\.com\/\S+(?=\s)/

/** Tailscale's own tool. */
export interface Tool {
  /** Everything it said, kept even when it failed or was stopped. */
  ask: (args: string[]) => Promise<string>
  /** Runs it until `end`, or until this app is gone. `lost` is called when it ends by itself after it was up. */
  hold: (args: string[], lost: () => void) => Promise<{ up: boolean; out: string; end: () => Promise<void> }>
}

/**
 * The shell's input is a pipe from this app, which closes when the app ends in any way, a crash or a kill included; then the tool is stopped.
 * What it passes on ends with it, so while the app is closed nothing reaches its port, and no other program on this Mac can take the port
 * and be handed the phone's key.
 */
export const HOLD = 'exec 3<&0; (read -r _ <&3; kill $$) >/dev/null 2>&1 & exec "$@" </dev/null'

export const toolAt = (path: string): Tool => ({
  ask: (args) => new Promise((done) => execFile(path, args, { timeout: ANSWER_MS }, (_error, stdout, stderr) => done(`${stdout}${stderr}`))),
  hold: (args, lost) =>
    new Promise((done) => {
      const child = spawn("/bin/sh", ["-c", HOLD, "sh", path, ...args], { stdio: "pipe" })
      const gone = new Promise<void>((ended) => child.once("exit", () => ended()))
      let out = ""
      let settled: "up" | "failed" | null = null
      let asked = false
      const end = () => {
        asked = true
        child.stdin.end()
        const force = setTimeout(() => child.kill("SIGKILL"), 2000)
        return gone.finally(() => clearTimeout(force))
      }
      const settle = (how: "up" | "failed") => {
        if (settled) return
        settled = how
        clearTimeout(timer)
        if (how === "failed") void end()
        done({ up: how === "up", out, end })
      }
      const timer = setTimeout(() => settle("failed"), ANSWER_MS)
      const heard = (words: Buffer) => {
        if (settled) return
        out += words.toString()
        if (out.includes("Available within your tailnet")) settle("up")
        // It would wait there for the owner; the app shows the page instead.
        else if (OK_PAGE.test(out)) settle("failed")
      }
      child.stdout.on("data", heard)
      child.stderr.on("data", heard)
      child.stdin.on("error", () => {})
      child.once("error", () => settle("failed"))
      child.once("exit", () => {
        child.stdin.end()
        if (settled === "up" && !asked) lost()
        settle("failed")
      })
    }),
})

export function tailscaleTool(): Tool | null {
  const path = TOOLS.find((candidate) => existsSync(candidate))
  return path ? toolAt(path) : null
}

/** This Mac's name on the owner's network and the owner's account, or why there is none, in words. */
export async function whereIsThisMac(tool: Tool): Promise<PhoneAddress> {
  const out = await tool.ask(["status", "--json"])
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

/** Has Tailscale pass one port of this Mac's name on to the phone's server, for as long as this app runs. */
async function carry(tool: Tool, lost: () => void): Promise<() => Promise<void>> {
  const { up, out, end } = await tool.hold(["serve", "--yes", `--https=${HTTPS_PORT}`, `http://127.0.0.1:${PHONE_PORT}`], lost)
  if (up) return end
  const page = OK_PAGE.exec(out)?.[0]
  throw new Refusal(page ? `Tailscale needs your OK once. Open ${page}, allow it, then try again.` : "Tailscale could not make the connection. Try again in a minute.")
}

/** The owner's phone: whether it may reach this Mac, where, and which phone. */
export class PhoneAccess {
  private address: PhoneAddress | null = null
  private problem: string | null = null
  private code: PhoneState["code"] = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private endCarrying: (() => Promise<void>) | null = null
  /** Moves on with every start and stop, so a start still waiting for Tailscale sees that it is no longer wanted. */
  private turn = 0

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
    await this.stop()
    if (!this.prefs.get("phone_on")) return
    const turn = this.turn
    const over = () => turn !== this.turn
    try {
      const tool = this.tool()
      if (!tool) throw new Refusal("Tailscale is not on this Mac. Get it free from tailscale.com, sign in, then come back.")
      const address = await whereIsThisMac(tool)
      if (over()) return
      // The port first: if another program holds it, nothing is passed on.
      await this.server.start(address)
      if (over()) return await this.server.stop()
      const end = await carry(tool, () => void (over() || this.fail("Tailscale stopped passing your phone on. Trying again.", SOON_MS)))
      if (over()) return await end()
      this.endCarrying = end
      this.address = address
      this.problem = null
    } catch (error) {
      if (!over()) await this.fail(error instanceof Refusal ? error.message : "The phone connection could not start. Quit and reopen CopyTrading.", RETRY_MS)
    }
  }

  private async fail(problem: string, again: number): Promise<void> {
    await this.stop()
    this.problem = problem
    this.retry = setTimeout(() => void this.start(), again)
  }

  async set(on: boolean): Promise<PhoneState> {
    this.prefs.set("phone_on", on)
    if (on) await this.start()
    else {
      await this.stop()
      this.code = this.problem = null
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

  /** Ends the connection, then the server behind it, so nothing is ever passed on to a port this app does not hold. */
  async stop(): Promise<void> {
    this.turn++
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    this.address = null
    const end = this.endCarrying
    this.endCarrying = null
    await end?.()
    await this.server.stop()
  }
}
