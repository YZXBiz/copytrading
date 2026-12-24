import { useCallback, useEffect, useRef, useState } from "react"
import type { Result } from "../../shared/contract"

export type Loaded<T> =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; data: T }

const failed = (error: unknown) => (error instanceof Error ? error.message : "The request failed.")

/**
 * Loads one bridge read; `retry` runs it again, and what is shown stays until the answer. A change in `key` starts over with a skeleton. With `everyMs` it
 * reads again on that interval without a skeleton, and a failed re-read keeps what is shown.
 */
export function useResult<T>(load: () => Promise<Result<T>>, key: string, everyMs?: number): Loaded<T> & { retry: () => void } {
  const [state, setState] = useState<Loaded<T>>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)
  const loaded = useRef<string | null>(null)

  useEffect(() => {
    let current = true
    const again = loaded.current === key
    loaded.current = key
    const read = (quiet: boolean) =>
      load().then(
        (result) => {
          if (!current) return
          // An identical re-read keeps the shown object, so charts and lists do not redraw or animate again.
          if (result.ok) setState((shown) => (shown.status === "ready" && JSON.stringify(shown.data) === JSON.stringify(result.value) ? shown : { status: "ready", data: result.value }))
          else setState((shown) => (quiet && shown.status === "ready" ? shown : { status: "error", error: result.error }))
        },
        (error: unknown) => {
          if (current) setState((shown) => (quiet && shown.status === "ready" ? shown : { status: "error", error: failed(error) }))
        },
      )
    setState((shown) => (again && shown.status === "ready" ? shown : { status: "loading" }))
    // Only one that reads again by itself may keep quiet about a failure: it soon corrects itself.
    void read(again && everyMs !== undefined)
    const timer = everyMs ? setInterval(() => void read(true), everyMs) : undefined
    return () => {
      current = false
      clearInterval(timer)
    }
    // `load` is a fresh closure each render; `key` and `attempt` say when to read again.
  }, [key, attempt, everyMs])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, retry }
}
