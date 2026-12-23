import { useEffect, useRef } from "react"

const TYPING = "input:not([type='range']), textarea, select, [contenteditable]:not([contenteditable='false'])"
const OVER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/** Held down, only these go on: walking a list. Anything else acts once a press. */
const WALKS = new Set(["j", "k", "ArrowDown", "ArrowUp"])

/** Single-letter keys that act on what is on screen: never while someone types, holds a modifier, or a dialog or menu is open. */
export function useKeys(keys: Record<string, (() => void) | undefined>) {
  const latest = useRef(keys)
  latest.current = keys
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      const act = latest.current[key]
      if (!act || (event.repeat && !WALKS.has(key)) || (event.target instanceof Element && event.target.closest(TYPING)) || document.querySelector(OVER)) return
      event.preventDefault()
      act()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
}
