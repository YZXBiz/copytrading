import { BrandMark } from "@/components/desk/CallMark"
import desk from "@/components/desk/desk.module.css"
import { Glyph, type GlyphName } from "@/components/desk/Glyph"
import { IconButton } from "@/components/desk/IconButton"
import { useCalls } from "@/features/activity/calls-store"
import { useAssistantPanel } from "@/features/assistant/assistant-panel"
import { usePendingRequests } from "@/features/settings/use-pending-requests"
import { shortcutOf } from "../../../shared/shortcuts"
import frame from "./frame.module.css"
import { type Route, type ScreenId, href, navigate } from "./route"

/** The pages a phone has; setting up and saved keys stay on the Mac. */
const ON_PHONE: ScreenId[] = ["accounts", "activity", "gurus"]

/** The strip of icons at the window's edge: every page, the search and the Assistant, each with its name and shortcut on hover. An orange dot means something waits for you there. */
export function Rail({ route, settingUp, onSearch }: { route: Route; settingUp: boolean; onSearch: () => void }) {
  const { waiting } = useCalls()
  const { open, toggle } = useAssistantPanel()
  // Agent requests waiting for approval are answered in Settings.
  const requests = usePendingRequests()
  const go = (screen: ScreenId, glyph: GlyphName, name: string, waits = false, label = name) => {
    const here = route.screen === screen || (screen === "accounts" && route.screen === "stock")
    return (
      <IconButton label={[label, shortcutOf(href(screen))].filter(Boolean).join("  ")} side="right" className={`${frame.go} ${ON_PHONE.includes(screen) ? "" : frame.macOnly}`} aria-current={here ? "page" : undefined} onClick={() => navigate(screen)}>
        <Glyph name={glyph} size={18} />
        <span className={frame.word}>{name}</span>
        {waits && <span className={frame.waits} />}
      </IconButton>
    )
  }
  return (
    <nav className={frame.rail} aria-label="Pages">
      <IconButton label="Search  ⌘K" side="right" className={frame.go} onClick={onSearch}>
        <Glyph name="search" size={18} />
        <span className={frame.word}>Search</span>
      </IconButton>
      {go("accounts", "home", "Accounts")}
      {go("activity", "calls", "Calls", waiting.length > 0, waiting.length > 0 ? `Calls, ${waiting.length} waiting` : undefined)}
      {go("gurus", "people", "Gurus")}
      <IconButton label="Assistant  ⌘J" side="right" className={`${frame.go} ${frame.macOnly}`} aria-pressed={open} onClick={toggle}>
        <Glyph name="spark" size={18} />
      </IconButton>
      <span className={desk.space} />
      {(settingUp || route.screen === "getting-started") && go("getting-started", "flag", "Getting Started")}
      {go("settings", "gear", "Settings", requests > 0, requests > 0 ? `Settings, ${requests} to approve` : undefined)}
      <span className={frame.macOnly} style={{ marginTop: 8 }}>
        <BrandMark size={24} />
      </span>
    </nav>
  )
}
