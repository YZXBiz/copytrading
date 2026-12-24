import type { Root } from "react-dom/client"
import type { DesktopApi, EngineState, FillAlert, Result } from "../../shared/contract"
import { askOwner } from "./ask"
import { Pair } from "./Pair"

// On the owner's phone there is no preload: the same calls go to the Mac over the owner's own network (electron/main/phone.ts).

export const AWAY = "Your Mac did not answer. Check that it is awake and that Tailscale is on."
type Answer = { result: Result<unknown> } | { confirm: { id: string; text: string } }

/** Sends one request to the Mac. A phone that is not paired, or no longer is, starts again at the code. */
async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  if (response.status === 401) window.location.reload()
  if (!response.ok) throw new Error(AWAY)
  return (await response.json()) as T
}

const away = (): Result<never> => ({ ok: false, error: AWAY })

const read = (name: string, params?: unknown) => post<Result<unknown>>("/api/read", { name, params }).catch(away)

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
  const events = new EventSource("/api/events")
  const on = <T,>(event: string, listener: (value: T) => void) => {
    const handler = (message: MessageEvent<string>) => listener(JSON.parse(message.data) as T)
    events.addEventListener(event, handler)
    return () => events.removeEventListener(event, handler)
  }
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
