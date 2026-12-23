import desk from "@/components/desk/desk.module.css"
import { useCalls } from "./calls-store"
import styles from "./calls.module.css"

/** The end of a list of calls: older ones, a page at a time, while the engine has any. */
export function OlderCalls() {
  const { posts } = useCalls()
  if (posts.status !== "ready" || !posts.hasOlder) return null
  const loading = posts.older === "loading"
  return (
    <div className={styles.older}>
      {typeof posts.older === "object" && <p role="alert">{posts.older.error}</p>}
      <button type="button" className={desk.raised} disabled={loading} aria-busy={loading} onClick={posts.showOlder}>
        {loading ? "Loading" : "Show older"}
      </button>
    </div>
  )
}
