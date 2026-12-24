import desk from "./desk.module.css"

/** How much of a limit is used, as a thin bar under its figure; the words beside it say the same. */
export function Meter({ used, of }: { used: number; of: number }) {
  return <dd className={desk.meter} aria-hidden="true" style={{ "--used": `${Math.max(0, Math.min(1, used / of)) * 100}%` } as React.CSSProperties} />
}
