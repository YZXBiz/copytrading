import type { ReactNode } from "react"
import { RailTopbar } from "@/components/arc/blocks/sidebar-rail/sidebar-rail"
import { AssistantToggle } from "@/features/assistant/AssistantToggle"
import { SCREENS } from "./screens"
import type { Route } from "./route"

/** The page's top bar: the rail's toggle and the screen's title, with Pause all (`before`) and the Assistant's one control at the right. */
export function AppHeader({ route, selectedAccountId, before }: { route: Route; selectedAccountId: string | null; before?: ReactNode }) {
  // An account page carries its own breadcrumb row beside its actions.
  return (
    <RailTopbar
      title={selectedAccountId ? undefined : SCREENS[route.screen].title}
      end={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {before}
          <AssistantToggle />
        </span>
      }
    />
  )
}
