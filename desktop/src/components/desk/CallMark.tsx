/** What became of a call, as the app's own mark shows it: the left half is the call, the right half is your copy. */
export type CallState = "copied" | "waiting" | "missed" | "skipped" | "talk" | "reading"

const LEFT = "M8.7 5.3a5.9 5.9 0 0 0 0 11.8Z"
const RIGHT = "M10.3 2.9a5.9 5.9 0 0 1 0 11.8Z"

const SAYS: Record<CallState, string> = {
  copied: "Copied",
  waiting: "Waiting for you",
  missed: "Missed",
  skipped: "Skipped",
  talk: "Nothing to trade",
  reading: "Being read",
}

/** The app's mark: a disc cut in two, the call in orange and your copy beside it. */
export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" style={{ display: "block", flex: "none" }}>
      <path d={LEFT} fill="var(--call)" />
      <path d={RIGHT} fill="var(--ink)" />
    </svg>
  )
}

export function CallMark({ state, size = 18 }: { state: CallState; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" role="img" aria-label={SAYS[state]} style={{ display: "block", flex: "none" }}>
      {state === "talk" || state === "reading" ? (
        <circle cx="10" cy="10" r="2.2" fill="var(--ink-3)" opacity=".6" />
      ) : (
        <>
          <path d={LEFT} fill="var(--call)" opacity={state === "missed" || state === "skipped" ? 0.45 : 1} />
          {state === "copied" ? (
            <path d={RIGHT} fill="var(--ink)" />
          ) : (
            <path d={RIGHT} fill="none" stroke={state === "waiting" ? "var(--ink-1)" : "var(--ink-3)"} strokeWidth="1.3" strokeDasharray={state === "waiting" ? "2.2 2" : undefined} />
          )}
        </>
      )}
    </svg>
  )
}
