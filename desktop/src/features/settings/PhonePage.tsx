import { useMemo, useState } from "react"
import { encode } from "uqr"
import type { PhoneState, Result } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { Switch } from "@/components/arc/switch/switch"
import { dateTime, timeOfDay } from "@/lib/format"
import { useResult } from "@/lib/use-result"
import { Note, type NoteState } from "./Note"
import { SectionError } from "./SectionError"
import { SettingsRow } from "./SettingsRow"
import { SectionSkeleton, SettingsSection } from "./SettingsSection"
import styles from "./settings.module.css"

/** The link as a picture the iPhone's camera opens. Dark on white in both themes: some cameras read nothing else. */
function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { border: 2 })
    return { size, path: data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("") }
  }, [text])
  return (
    <svg className={styles.qr} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code of the link" shapeRendering="crispEdges">
      <path d={path} />
    </svg>
  )
}

/** The owner's own phone: turn it on, scan the link with the phone, type the code there. */
export function PhonePage() {
  // Read again while it is open: the phone pairs, the code ends and Tailscale comes up on their own.
  const phone = useResult(() => window.copytrading.read.getPhone(), "phone", 2000)
  const [note, setNote] = useState<NoteState | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  if (phone.status === "loading") return <SectionSkeleton rows={2} label="Loading your phone's settings" />
  if (phone.status === "error") return <SectionError title="Your phone's settings did not load" message={phone.error} onRetry={phone.retry} />
  const { on, url, code, paired_at, problem } = phone.data

  async function run(change: () => Promise<Result<PhoneState>>) {
    setBusy(true)
    const result = await change()
    setBusy(false)
    setNote(result.ok || result.cancelled ? null : { kind: "problem", text: result.error })
    phone.retry()
  }
  const { act } = window.copytrading

  return (
    <div className={styles.page}>
      {(note ?? (problem ? { kind: "problem" as const, text: problem } : null)) && <Note note={note ?? { kind: "problem", text: problem! }} />}
      <SettingsSection hint="Your iPhone reaches this Mac over Tailscale, a private network of your own devices. While this is on, CopyTrading keeps this Mac awake. On battery, a closed lid still puts it to sleep.">
        <SettingsRow title="Use CopyTrading on my iPhone">
          <Switch aria-label="Use CopyTrading on my iPhone" checked={on} disabled={busy} onCheckedChange={(next) => void run(() => act.setPhone({ on: next }))} />
        </SettingsRow>
        {url && on && (
          <SettingsRow title="Open it on your iPhone" description="Scan this with the camera. In Safari tap •••, Share, then Add to Home Screen.">
            {!paired_at && <QrCode text={url} />}
            <Button type="button" variant="secondary" size="sm" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}>
              {copied ? "Copied" : "Copy link"}
            </Button>
          </SettingsRow>
        )}
        {url && on && (
          <SettingsRow title={paired_at ? "Your phone" : "Code"} description={paired_at ? `Connected since ${dateTime(paired_at)}` : code ? `Type it on your iPhone before ${timeOfDay(new Date(code.until).toISOString())}.` : "Your iPhone asks for it the first time."}>
            {paired_at ? (
              <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void run(() => act.forgetPhone())}>
                Forget
              </Button>
            ) : code ? (
              <strong className={styles.code}>{code.code}</strong>
            ) : (
              <Button type="button" size="sm" disabled={busy} onClick={() => void run(() => act.newPhoneCode())}>
                Show a code
              </Button>
            )}
          </SettingsRow>
        )}
      </SettingsSection>
    </div>
  )
}
