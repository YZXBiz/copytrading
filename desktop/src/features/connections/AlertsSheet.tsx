import { Notification01Icon } from "@/components/icons/Notification01Icon"
import { Button } from "@/components/arc/button/button"
import { ConnectionCheck } from "./ConnectionCheck"
import { EditorSheet } from "./EditorSheet"
import { TextField } from "./TextField"
import { edit, keysOf, useSetup } from "./setup-store"
import styles from "./connections.module.css"

/** The Telegram bot that messages your phone when an order fills, waits for you, or copying stops. */
export function AlertsSheet({ onClose }: { onClose: () => void }) {
  const s = useSetup()
  const { draft } = s
  const saved = keysOf(s)?.alertToken
  return (
    <EditorSheet
      title="Telegram alerts"
      description="A message on your phone when an order fills, a post waits for you, or copying stops."
      onClose={onClose}
      footer={
        <div className={styles.footerEnd}>
          <Button size="sm" type="button" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className={styles.fields}>
        <TextField
          label="Bot token"
          hint={saved ? "Kept encrypted on this Mac. Leave blank to keep the saved token." : "From @BotFather in Telegram. Send your bot one message so it can reply."}
          value={draft.alert_token}
          onChange={(alert_token) => edit((d) => ({ ...d, alert_token }))}
          type="password"
          placeholder={saved ? "Saved" : "Required"}
        />
        <TextField
          label="Chat ID"
          hint="Your ID from @userinfobot. Clear it to turn alerts off."
          value={draft.alert_chat_id}
          onChange={(alert_chat_id) => edit((d) => ({ ...d, alert_chat_id }))}
          placeholder="Off"
          inputMode="numeric"
        />
      </div>
      <ConnectionCheck subject="alerts" name="Telegram" icon={Notification01Icon} description="Signs in as your bot and finds the chat above." />
    </EditorSheet>
  )
}
