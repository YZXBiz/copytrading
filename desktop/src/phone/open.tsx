import type { Root } from "react-dom/client"
import type { DesktopApi, EngineState, FillAlert, Result } from "../../shared/contract"
import { askOwner } from "./ask"
import { Pair } from "./Pair"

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
const read = (name: string, params?: unknown) => post<Result<unknown>>("/api/read", { name, params }, AbortSignal.timeout(15_000)).catch(away)

/** The Mac may ask the owner first, in its own words; the answer goes back under the question's id. */
async function act(name: string, params?: unknown): Promise<Result<unknown>> {
  try {
    let answer = await post<Answer>("/api/act", { name, params })
    while ("confirm" in answer) answer = await post<Answer>("/api/answer", { id: answer.confirm.id, yes: await askOwner(answer.confirm.text, name) })
    return answer.result
  } catch {
    return away()
  }
}

const named = (send: (name: string, params?: unknown) => Promise<Result<unknown>>) => new Proxy({}, { get: (_target, name) => (params?: unknown) => send(String(name), params) })

function connect(): DesktopApi {
  const handlers = new Set<[event: string, handler: (message: MessageEvent<string>) => void]>()
  let events: EventSource
  const listen = () => {
    events = new EventSource("/api/events")
    for (const [event, handler] of handlers) events.addEventListener(event, handler)
    // Safari tries again by itself after a lost connection, but not after an error page, which is what Tailscale answers while the app on the Mac is closed.
    events.onerror = () => void (events.readyState === EventSource.CLOSED && setTimeout(listen, 3000))
  }
  const on = <T,>(event: string, listener: (value: T) => void) => {
    const entry: [string, (message: MessageEvent<string>) => void] = [event, (message) => listener(JSON.parse(message.data) as T)]
    handlers.add(entry)
    events.addEventListener(...entry)
    return () => {
      handlers.delete(entry)
      events.removeEventListener(...entry)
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

/** Resolves once this phone is paired and the pages can ask the Mac. */
export async function openOnPhone(root: Root): Promise<void> {
  const response = await fetch("/api/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "getTheme" }) }).catch(() => null)
  if (response?.status === 401) await new Promise<void>((paired) => root.render(<Pair onPaired={paired} />))
  window.copytrading = connect()
}
