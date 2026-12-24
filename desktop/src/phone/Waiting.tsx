import { BrandMark } from "@/components/desk/CallMark"
import styles from "./phone.module.css"

/** Shown until the Mac answers. A Mac that answers at once never shows it, and what to check comes only after a few seconds (both by CSS). */
export const Waiting = () => (
  <main className={`${styles.pair} ${styles.waiting}`} role="status">
    <BrandMark size={48} />
    <h1>Connecting to your Mac</h1>
    <p>It opens as soon as your Mac answers. CopyTrading has to be open there, with Phone on in Settings, and Tailscale has to be on here.</p>
  </main>
)
