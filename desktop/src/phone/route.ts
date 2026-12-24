import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { type Route, parseHash } from "@/features/shell/route"

// The phone's pages are the Mac's own addresses. Three are tabs; a stock, a call or a guru slides in over the tab it was opened from.

const isOver = ({ screen, id }: Route) => screen === "stock" || ((screen === "activity" || screen === "gurus") && id !== null)

export interface PhoneRoute {
  /** The tab at the bottom. */
  tab: Route
  /** The page over it, if one is open. */
  over: Route | null
}

/** Follows the address. A page slides in from the right and back out; when iOS already moved it under the finger, it only changes. */
export function usePhoneRoute(): PhoneRoute {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  const tab = useRef<Route>(isOver(route) ? parseHash("") : route)
  const last = useRef(route)
  useEffect(() => {
    let swiped = false
    const popped = (event: PopStateEvent) => void (swiped = event.hasUAVisualTransition)
    const changed = () => {
      const next = parseHash(window.location.hash)
      const [was, is] = [isOver(last.current), isOver(next)]
      last.current = next
      const go = () => flushSync(() => setRoute(next))
      if (swiped || was === is || !document.startViewTransition) go()
      else {
        document.documentElement.dataset.go = is ? "in" : "out"
        document.startViewTransition(go)
      }
      swiped = false
    }
    window.addEventListener("popstate", popped)
    window.addEventListener("hashchange", changed)
    return () => {
      window.removeEventListener("popstate", popped)
      window.removeEventListener("hashchange", changed)
    }
  }, [])
  if (!isOver(route)) tab.current = route
  return { tab: tab.current, over: isOver(route) ? route : null }
}

/** Back to where the page was opened from; opened by a notification or a link, there is nothing behind it but its tab. */
export function goBack(tab: Route) {
  if (window.history.length > 1) window.history.back()
  else window.location.replace(`#/${tab.screen}`)
}
