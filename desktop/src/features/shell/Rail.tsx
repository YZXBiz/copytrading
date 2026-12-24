import desk from "@/components/desk/desk.module.css"
import { Glyph, type GlyphName } from "@/components/desk/Glyph"
import { IconButton } from "@/components/desk/IconButton"
import { useCalls } from "@/features/activity/calls-store"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { usePendingRequests } from "@/features/settings/use-pending-requests"
import { shortcutOf } from "../../../shared/shortcuts"
import { CopyingButton } from "./CopyingButton"
import frame from "./frame.module.css"
import { type Route, type ScreenId, href, navigate } from "./route"
import type { CopyingStatus } from "./use-copying-status"

/** The icons that stand in for the sidebar while it is hidden: every page, the search and the Assistant, each with its name and shortcut on hover. An orange dot means something waits for you there. */
export function Rail({ route, settingUp, copying, onSearch }: { route: Route; settingUp: boolean; copying: CopyingStatus; onSearch: () => void }) {
  const { waiting } = useCalls()
  const { open, toggle } = useAssistantPanel()
  // Agent requests waiting for approval are answered in Settings.
  const requests = usePendingRequests()
  const go = (screen: ScreenId, glyph: GlyphName, label: string, waits = false) => {
    const here = route.screen === screen || (screen === "accounts" && route.screen === "stock")
    return (
      <IconButton label={[label, shortcutOf(href(screen))].filter(Boolean).join("  ")} side="right" className={frame.go} aria-current={here ? "page" : undefined} onClick={() => navigate(screen)}>
        <Glyph name={glyph} size={18} />
        {waits && <span className={frame.waits} />}
      </IconButton>
    )
  }
  return (
    <nav className={frame.rail} aria-label="Pages">
      <IconButton label="Search  ⌘K" side="right" className={frame.go} onClick={onSearch}>
        <Glyph name="search" size={18} />
      </IconButton>
      {go("accounts", "home", "Accounts")}
      {go("activity", "calls", waiting.length > 0 ? `Calls, ${waiting.length} waiting` : "Calls", waiting.length > 0)}
      {go("gurus", "people", "Gurus")}
      <IconButton label="Assistant  ⌘J" side="right" className={frame.go} aria-pressed={open} onClick={toggle}>
        <Glyph name="spark" size={18} />
      </IconButton>
      <span className={desk.space} />
      {(settingUp || route.screen === "getting-started") && go("getting-started", "flag", "Getting Started")}
      {go("settings", "gear", requests > 0 ? `Settings, ${requests} to approve` : "Settings", requests > 0)}
      <CopyingButton copying={copying} small />
    </nav>
  )
}
