import { Button } from "@/components/arc/button/button"
import { derive } from "@/features/connections/derive"
import { useSetup } from "@/features/connections/setup-store"
import { navigate } from "@/features/shell/route"
import { SettingsRow } from "./SettingsRow"
import { SettingsSection } from "./SettingsSection"

/** Where the app's alerts go: this Mac always, and the owner's phone once Telegram alerts are connected. */
export function AlertsSection() {
  const target = derive(useSetup())?.facts.saved?.notification
  const phone = !target ? "Off" : target.service === "telegram" ? `Telegram chat ${target.chat_id}` : "Discord"
  return (
    <SettingsSection title="Alerts">
      <SettingsRow title="On this Mac" description="Copying stopped or paused, a call waiting for you, an agent asking for approval." />
      <SettingsRow title="On your phone" description={target ? `${phone}. Fills, and copying stopped.` : "Off. If copying stops while you are away, only this Mac says so."} tone={target ? undefined : "caution"}>
        <Button type="button" variant="secondary" size="sm" onClick={() => navigate("settings", "connections", "alerts")}>
          {target ? "Change" : "Set up"}
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}
