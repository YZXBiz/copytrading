import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"

// The window follows the system appearance (main sets it from Settings, dark by default); the `dark` class and `data-theme` carry it to the old tokens and the new ones.
const dark = window.matchMedia("(prefers-color-scheme: dark)")
const applyTheme = () => {
  document.documentElement.classList.toggle("dark", dark.matches)
  document.documentElement.dataset.theme = dark.matches ? "dark" : "light"
}
applyTheme()
dark.addEventListener("change", applyTheme)

const root = createRoot(document.getElementById("root")!)
/** With no preload this is the owner's phone, which has pages of its own. Not awaited at the top level: the pages import from this file, and each would wait for the other. */
async function open() {
  const onPhone = !window.copytrading
  if (onPhone) await (await import("./phone/open")).openOnPhone(root)
  const App = onPhone ? (await import("./phone/PhoneApp")).PhoneApp : (await import("./App")).default
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
void open()
