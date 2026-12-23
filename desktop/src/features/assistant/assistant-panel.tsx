import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { ASSISTANT_EVENT } from "../../../shared/shortcuts"

interface PanelState {
  open: boolean
  setOpen: (open: boolean) => void
  toggle: () => void
}
const PanelContext = createContext<PanelState | null>(null)

/** Whether the Assistant is open beside the page, and the controls to change it (the icon strip, ⌘J and the search use these). */
export function useAssistantPanel(): PanelState {
  const state = useContext(PanelContext)
  if (!state) throw new Error("useAssistantPanel needs the AssistantPanelProvider")
  return state
}

export function AssistantPanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const toggle = useCallback(() => setOpen((was) => !was), [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey && event.key.toLowerCase() === "j") {
        event.preventDefault()
        toggle()
      }
    }
    window.addEventListener("keydown", onKey)
    // The app menu's ⌘J reaches the page as this event instead of a key press, so one or the other fires, never both.
    window.addEventListener(ASSISTANT_EVENT, toggle)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener(ASSISTANT_EVENT, toggle)
    }
  }, [toggle])
  const state = useMemo(() => ({ open, setOpen, toggle }), [open, toggle])
  return <PanelContext.Provider value={state}>{children}</PanelContext.Provider>
}
