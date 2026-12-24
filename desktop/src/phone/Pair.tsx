import { type FormEvent, useState } from "react"
import { BrandMark } from "@/components/desk/CallMark"
import { AWAY } from "./open"
import styles from "./phone.module.css"

/** iOS keeps a Home Screen app's sign-in apart from Safari's, so the code is typed in the app itself. */
const inSafari = (navigator as { standalone?: boolean }).standalone === false

/** The first time on a phone: add it to the Home Screen, then type the code the Mac shows. */
export function Pair({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function pair(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const response = await fetch("/api/pair", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null)
    const answer = response?.ok ? ((await response.json()) as { ok: boolean; error?: string }) : { ok: false, error: AWAY }
    setBusy(false)
    if (answer.ok) return onPaired()
    setCode("")
    setError(answer.error ?? AWAY)
  }

  return (
    <main className={styles.pair}>
      <BrandMark size={48} />
      {inSafari ? (
        <>
          <h1>Add CopyTrading to your Home Screen</h1>
          <p>Tap ••• beside the address, then Share, then Add to Home Screen. Open it from there to finish.</p>
        </>
      ) : (
        <form onSubmit={(event) => void pair(event)}>
          <h1>Type the code from your Mac</h1>
          <p>On your Mac, open CopyTrading, then Settings, then Phone.</p>
          <input aria-label="Code" inputMode="numeric" autoComplete="off" autoFocus maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy || code.length !== 8}>
            Connect
          </button>
        </form>
      )}
    </main>
  )
}
