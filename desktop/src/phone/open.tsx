import type { Root } from "react-dom/client"
import type { DesktopApi, EngineState, FillAlert, Result } from "../../shared/contract"
import { askHere, askOwner } from "./ask"
import { Pair } from "./Pair"
import { patiently } from "./patience"
import { Waiting } from "./Waiting"

// On the owner's phone there is no preload: the same calls go to the Mac over the owner's own network (electron/main/phone.ts).

export const AWAY = "Your Mac did not answer. Check that it is awake and that Tailscale is on."
type Answer = { result: Result<unknown> } | { confirm: { id: string; text: string } }

/** Sends one request to the Mac. A phone that is not paired, or no longer is, starts again at the code. */
async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal })
  if (response.status === 401) window.location.reload()
  if (!response.ok) throw new Error(AWAY)
  return (await response.json()) as T
}

const away = (): Result<never> => ({ ok: false, error: AWAY })

// A sleeping Mac does not refuse, it says nothing: then the last figures are marked as old after this long. An action waits for its answer.
const read = (name: string, params?: unknown) => patiently(() => post<Result<unknown>>("/api/read", { name, params }, AbortSignal.timeout(15_000))).catch(away)

/** An action is sent once and never again, so the line is tried first with a question, which may be repeated until the Mac is there. */
async function reach(): Promise<void> {
  if (!(await read("getTheme")).ok) throw new Error(AWAY)
}

/** The Mac may ask the owner first, in its own words; the answer goes back under the question's id. */
async function act(name: string, params?: unknown): Promise<Result<unknown>> {
  try {
    await reach()
    let answer = await post<Answer>("/api/act", { name, params })
    while ("confirm" in answer) {
      const yes = await (askHere.get(params as object)?.(answer.confirm.text) ?? askOwner(answer.confirm.text, name))
      await reach()
      answer = await post<Answer>("/api/answer", { id: answer.confirm.id, yes })
    }
    return answer.result
  } catch {
    return away()
  }
}

const named = (send: (name: string, params?: unknown) => Promise<Result<unknown>>) => new Proxy({}, { get: (_target, name) => (params?: unknown) => send(String(name), params) })

const SILENT_MS = 50_000

function connect(): DesktopApi {
  const handlers = new Set<[event: string, handler: (message: MessageEvent<string>) => void]>()
  let events: EventSource | undefined
  let again: ReturnType<typeof setTimeout>
  const listenIn = (ms: number) => {
    clearTimeout(again)
    again = setTimeout(listen, ms)
  }
  const listen = () => {
    events?.close()
    const line = (events = new EventSource("/api/events"))
    for (const [event, handler] of handlers) line.addEventListener(event, handler)
    // The Mac is heard every twenty seconds. A line that has gone silent is dead even when Safari still calls it open.
    line.addEventListener("beat", () => listenIn(SILENT_MS))
    // Safari tries again by itself after a lost connection, but not after an error page, which is what Tailscale answers while the app on the Mac is closed.
    line.onerror = () => line.readyState === EventSource.CLOSED && listenIn(3000)
    listenIn(SILENT_MS)
  }
  // iOS cuts the line of an app in the background without telling it.
  document.addEventListener("visibilitychange", () => void (document.hidden || listen()))
  const on = <T,>(event: string, listener: (value: T) => void) => {
    const entry: [string, (message: MessageEvent<string>) => void] = [event, (message) => listener(JSON.parse(message.data) as T)]
    handlers.add(entry)
    events?.addEventListener(...entry)
    return () => {
      handlers.delete(entry)
      events?.removeEventListener(...entry)
    }
  }
  listen()
  // The app on the Mac was opened again, perhaps as a newer version: this page and any question it asked belong to the one before.
  let run: string | null = null
  on<string>("run", (now) => {
    if (run !== null && run !== now) window.location.reload()
    run = now
  })
  let last: EngineState | null = null
  const first = new Promise<EngineState>((resolve) => on<EngineState>("state", (state) => resolve((last = state))))
  return {
    read: named(read),
    act: named(act),
    engine: { state: async () => last ?? first, onState: (listener) => on<EngineState>("state", listener), onFill: (listener) => on<FillAlert>("fill", listener) },
  } as DesktopApi
}

/** The page and its files, kept on the phone; public/phone-sw.js opens them when the Mac is slow or away. */
const PAGES = "pages"

/** Whether the icon opened a kept page that is older than the app on the Mac. That page is dropped, so loading again takes the Mac's. */
async function isOld(): Promise<boolean> {
  const pages = await caches.open(PAGES)
  if (!(await pages.match("/"))) return false
  const now = await fetch("/", { cache: "no-store" })
  const mine = document.querySelector<HTMLScriptElement>("script[type=module]")!.src.split("/").pop()!
  return now.ok && !(await now.text()).includes(mine) && pages.delete("/")
}

async function keepPages(): Promise<void> {
  await navigator.serviceWorker.register("/phone-sw.js")
  const files = performance.getEntriesByType("resource").map((entry) => new URL(entry.name).pathname).filter((path) => path.startsWith("/assets/"))
  const pages = await caches.open(PAGES)
  await pages.addAll(["/", ...new Set(files)])
  for (const kept of await pages.keys()) if (!["/", ...files].includes(new URL(kept.url).pathname)) await pages.delete(kept)
}

const KEEP_AFTER_MS = 3000

/** Resolves once this phone is paired and the pages can ask the Mac; until the Mac answers it says so and keeps trying. */
export async function openOnPhone(root: Root): Promise<void> {
  for (;;) {
    root.render(<Waiting />)
    const answer = await fetch("/api/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "getTheme" }), signal: AbortSignal.timeout(5000) }).catch(() => null)
    if (answer?.ok || answer?.status === 401) {
      if (await isOld().catch(() => false)) {
        window.location.reload()
        return new Promise(() => {}) // this page is on its way out: nothing of it may open
      }
      if (answer.status === 401) await new Promise<void>((paired) => root.render(<Pair onPaired={paired} />))
      break
    }
    await new Promise((done) => setTimeout(done, 1000))
  }
  window.copytrading = connect()
  // Once the pages have loaded their files. A phone that keeps nothing still works, only not while the Mac is away.
  setTimeout(() => void keepPages().catch(() => undefined), KEEP_AFTER_MS)
}
