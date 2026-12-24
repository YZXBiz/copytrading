import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto"
import { readFileSync } from "node:fs"
import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http"
import { extname, join, normalize, sep } from "node:path"
import { type ActName, type EngineState, type FillAlert, type PairedPhone, QUESTION_TIMED_OUT, type ReadName, type Result } from "../../shared/contract"
import type { Api } from "./api"

// The app's pages for the owner's own phone. It listens on this Mac only: Tailscale carries the owner's phone to it over HTTPS and
// names who asks. That name alone is not trusted, because any program on this Mac could send it: the phone must also hold the key it
// was given when the owner typed the code shown on this Mac. One phone at a time.

export const PHONE_PORT = 47615

/** What the phone may read: what its pages show. Saved keys, backups, agents and logs stay on the Mac. */
export const PHONE_READS: readonly ReadName[] = [
  "getStatus", "getEngineStatus", "getAccounts", "getEquityHistory", "getSourceActivity", "getGuruActivity", "getGuruDayStats", "getAccountFeed",
  "getQuote", "getBars", "getDailyBars", "getGuruPerformance", "getManualCommand", "listManualCommands", "previewManualOrder", "previewLotSale",
  "getSetup", "getLimits", "getTheme", "getSkippedCalls",
]
/** What it may do: answer calls, sell what is held, pause and start. Limits, setup and keys are changed on the Mac. */
export const PHONE_ACTS: readonly ActName[] = ["saveManualCorrection", "confirmManualOrders", "confirmLotSale", "pauseTrading", "startCopying", "controlAccount", "setSkippedCalls"]

const CODE_MS = 5 * 60_000
/** How often the phone hears that the line is alive; it opens a new one after more than two of these in silence. */
const BEAT_MS = 20_000
const CODE_TRIES = 5
/** A confirmation nobody answers is a no. */
const ANSWER_MS = 2 * 60_000
const MAX_BODY = 64 * 1024
const COOKIE = "__Host-copytrading"
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" }

const digest = (text: string) => createHash("sha256").update(text).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

export interface PhoneDeps {
  /** The built pages. */
  files: string
  /** The app's api, asking `confirm` where the Mac would show its dialog. */
  api: (confirm: (text: string) => Promise<boolean>) => Api
  state: () => EngineState
  picture: (id: string) => Response
  logo: (symbol: string) => Response | Promise<Response>
  /** The paired phone, kept across launches: a hash of its key, never the key. */
  paired: { get: () => PairedPhone | null; set: (phone: PairedPhone | null) => void }
  /** Told when a phone is paired, so the owner sees it on the Mac too. */
  onPaired: () => void
}

/** Where the phone finds this Mac, and whose Tailscale account may ask. */
export interface PhoneAddress {
  host: string
  login: string
}

type Answer = { result: Result<unknown> } | { confirm: { id: string; text: string } }

/** One thing the phone asked for: it ends in a result, with a confirmation or more on the way. */
class Run {
  private question = Promise.withResolvers<Answer>()
  private readonly done: Promise<Answer>

  constructor(start: (confirm: (text: string) => Promise<boolean>) => Promise<Result<unknown>>, asked: Map<string, { run: Run; answer: (yes: boolean) => void }>) {
    const confirm = (text: string) =>
      new Promise<boolean>((resolve) => {
        const id = randomUUID()
        const answer = (yes: boolean) => {
          clearTimeout(timer)
          if (asked.delete(id)) resolve(yes)
        }
        const timer = setTimeout(() => answer(false), ANSWER_MS)
        asked.set(id, { run: this, answer })
        this.question.resolve({ confirm: { id, text } })
      })
    this.done = start(confirm).then((result) => ({ result }))
  }

  /** The next thing to tell the phone: a question for the owner, or how it ended. */
  next(): Promise<Answer> {
    const asked = this.question.promise.then((question) => {
      this.question = Promise.withResolvers<Answer>()
      return question
    })
    return Promise.race([asked, this.done])
  }
}

export class PhoneServer {
  private server: Server | null = null
  private address: PhoneAddress | null = null
  private code: { value: string; until: number; tries: number } | null = null
  private readonly asked = new Map<string, { run: Run; answer: (yes: boolean) => void }>()
  private readonly listeners = new Set<ServerResponse>()
  /** This run of the app. A page left open on the phone through a restart or an update sees it change, and loads again. */
  private readonly run = randomUUID()
  private beat: ReturnType<typeof setInterval> | undefined

  constructor(private readonly deps: PhoneDeps) {}

  get port(): number | null {
    const address = this.server?.address()
    return address && typeof address === "object" ? address.port : null
  }

  async start(address: PhoneAddress, port = PHONE_PORT): Promise<void> {
    await this.stop()
    this.address = address
    const server = createServer((request, response) => {
      this.handle(request, response).catch(() => {
        if (!response.headersSent) response.writeHead(500)
        response.end()
      })
    })
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject)
      server.listen(port, "127.0.0.1", resolve)
    })
    this.server = server
    this.beat = setInterval(() => this.tell("beat", null), BEAT_MS)
  }

  async stop(): Promise<void> {
    this.code = null
    clearInterval(this.beat)
    for (const { answer } of [...this.asked.values()]) answer(false)
    for (const listener of this.listeners) listener.end()
    const server = this.server
    this.server = null
    if (!server) return
    const closed = new Promise((done) => server.close(done))
    server.closeAllConnections()
    await closed
  }

  /** A new code for the owner to type on the phone: eight digits, five minutes, five tries. */
  newCode(): { code: string; until: number } {
    const value = String(randomInt(0, 1e8)).padStart(8, "0")
    this.code = { value, until: Date.now() + CODE_MS, tries: 0 }
    return { code: value, until: this.code.until }
  }

  /** Lets no phone in until another is paired. */
  forget(): void {
    this.deps.paired.set(null)
    for (const { answer } of [...this.asked.values()]) answer(false)
    for (const listener of this.listeners) listener.end()
  }

  tellState(): void {
    this.tell("state", this.deps.state())
  }

  tellFill(fill: FillAlert): void {
    this.tell("fill", fill)
  }

  private tell(event: string, data: unknown): void {
    for (const listener of this.listeners) listener.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  private isPaired(request: IncomingMessage): boolean {
    const phone = this.deps.paired.get()
    const key = (request.headers.cookie ?? "").split("; ").find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
    return Boolean(phone && key) && same(digest(key!).toString("hex"), phone!.key_sha256)
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const send = (status: number, value?: unknown, headers: Record<string, string> = {}) => {
      response.writeHead(status, { "cache-control": "no-store", "x-content-type-options": "nosniff", ...(value === undefined ? {} : { "content-type": "application/json" }), ...headers })
      response.end(value === undefined ? undefined : JSON.stringify(value))
    }
    // Tailscale's own name for this Mac and the owner's own account, or nothing: another site's page, or a friend the Mac is shared with, gets no further.
    const { host, login } = this.address!
    if (request.headers.host !== host || request.headers["tailscale-user-login"] !== login) return send(403)
    const path = new URL(request.url ?? "/", `https://${host}`).pathname

    if (request.method === "GET" && !/^\/(api|picture|logo)\//.test(path)) return this.file(path, send, response)
    if (request.method === "POST" && request.headers.origin !== `https://${host}`) return send(403)
    if (request.method === "POST" && path === "/api/pair") return this.pair(await read(request), send)
    if (!this.isPaired(request)) return send(401)

    if (request.method === "GET") {
      const [, kind, name = ""] = path.split("/")
      if (path === "/api/events") return this.listen(request, response)
      if (kind !== "picture" && kind !== "logo") return send(404)
      const found = await (kind === "picture" ? this.deps.picture(name) : this.deps.logo(name))
      response.writeHead(found.status, { ...Object.fromEntries(found.headers), "x-content-type-options": "nosniff" })
      return void response.end(Buffer.from(await found.arrayBuffer()))
    }
    if (request.method !== "POST") return send(405)

    const { name, params, id, yes } = await read(request)
    if (path === "/api/read") return send(200, PHONE_READS.includes(name as ReadName) ? await this.deps.api(async () => false).read(name, params) : NOT_HERE)
    if (path === "/api/act") return send(200, PHONE_ACTS.includes(name as ActName) ? await new Run((confirm) => this.deps.api(confirm).act(name, params), this.asked).next() : { result: NOT_HERE })
    if (path === "/api/answer") {
      const asked = this.asked.get(String(id))
      if (!asked) return send(200, { result: { ok: false, error: QUESTION_TIMED_OUT } })
      asked.answer(yes === true)
      return send(200, await asked.run.next())
    }
    return send(404)
  }

  private pair(body: Record<string, unknown>, send: (status: number, value?: unknown, headers?: Record<string, string>) => void): void {
    const code = this.code
    if (!code || Date.now() > code.until || code.tries >= CODE_TRIES) return send(200, { ok: false, error: "This code has ended. Get a new one on your Mac: Settings, then Phone." })
    code.tries++
    if (!same(String(body.code), code.value)) return send(200, { ok: false, error: "That is not the code on your Mac." })
    this.code = null
    const key = randomBytes(32).toString("base64url")
    this.deps.paired.set({ key_sha256: digest(key).toString("hex"), paired_at: new Date().toISOString() })
    this.deps.onPaired()
    // Kept by the browser out of the page's reach, sent only to this Mac over HTTPS, and never on a request another site starts.
    send(200, { ok: true, value: null }, { "set-cookie": `${COOKIE}=${key}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=34560000` })
  }

  private listen(request: IncomingMessage, response: ServerResponse): void {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" })
    this.listeners.add(response)
    request.on("close", () => this.listeners.delete(response))
    response.write(`event: run\ndata: ${JSON.stringify(this.run)}\n\n`)
    response.write(`event: state\ndata: ${JSON.stringify(this.deps.state())}\n\n`)
  }

  private file(path: string, send: (status: number) => void, response: ServerResponse): void {
    const name = normalize(path === "/" ? "/index.html" : decodeURIComponent(path))
    const full = join(this.deps.files, name)
    const type = TYPES[extname(full)]
    if (!type || !full.startsWith(this.deps.files + sep)) return send(404)
    let bytes: Buffer
    try {
      bytes = readFileSync(full)
    } catch {
      return send(404)
    }
    // The built files carry their hash in their names; the page that names them is always read again.
    response.writeHead(200, { "content-type": type, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "cache-control": name.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" })
    response.end(bytes)
  }
}

const NOT_HERE = { ok: false, error: "This is done on your Mac." }

/** A small JSON object, or an empty one. */
async function read(request: IncomingMessage): Promise<Record<string, unknown>> {
  if (request.headers["content-type"] !== "application/json") return {}
  const parts: Buffer[] = []
  let size = 0
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length
    if (size > MAX_BODY) return {}
    parts.push(part)
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"))
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
