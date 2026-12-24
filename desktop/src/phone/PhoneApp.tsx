import { useState } from "react"
import { MotionConfig } from "motion/react"
import { ToastStackProvider } from "@/components/arc/toast-stack/toast-stack"
import { Glyph, type GlyphName } from "@/components/desk/Glyph"
import { Nothing } from "@/components/desk/Nothing"
import { CallsProvider, useCalls } from "@/features/activity/calls-store"
import { AssistantPanelProvider } from "@/features/assistant/assistant-panel"
import { FillToasts } from "@/features/shell/FillToasts"
import { type ScreenId, parseHash } from "@/features/shell/route"
import { type Desk, useDesk } from "@/features/shell/use-desk"
import { Call } from "./Call"
import { Home } from "./Home"
import { Calls, GuruPage, Gurus, Search } from "./Lists"
import { Away } from "./parts"
import { type PhoneRoute, usePhoneRoute } from "./route"
import { Stock } from "./Stock"
import styles from "./phone.module.css"

const TABS: { screen: ScreenId; glyph: GlyphName; name: string }[] = [
  { screen: "accounts", glyph: "home", name: "Home" },
  { screen: "activity", glyph: "calls", name: "Calls" },
  { screen: "gurus", glyph: "people", name: "Gurus" },
]
/** The posts' own effects follow a Mac address; the phone opens a call as a page of its own. */
const NO_ROUTE = parseHash("")

function Pages({ route: { tab, over }, desk }: { route: PhoneRoute; desk: Desk }) {
  const { waiting, gurus } = useCalls()
  // The tab search was opened from; leaving that tab closes it.
  const [searching, setSearching] = useState<ScreenId | null>(null)
  const search = searching === tab.screen
  const guru = over?.screen === "gurus" ? gurus.find((g) => g.id === over.id) : undefined
  return (
    <div className={styles.app}>
      <main className={styles.page} inert={over !== null}>
        {search ? (
          <Search desk={desk} />
        ) : tab.screen === "accounts" || tab.screen === "stock" ? (
          <Home id={tab.id} desk={desk} />
        ) : tab.screen === "activity" ? (
          <Calls />
        ) : tab.screen === "gurus" ? (
          <Gurus desk={desk} />
        ) : (
          <div className={styles.alone}>
            <Nothing title="This part is on your Mac" description="Setting up, limits and saved keys are changed there." />
          </div>
        )}
      </main>
      <nav className={styles.tabs} aria-label="Pages" inert={over !== null}>
        <div>
          {TABS.map(({ screen, glyph, name }) => (
            <a key={screen} href={`#/${screen}`} aria-current={!search && tab.screen === screen ? "page" : undefined} onClick={() => setSearching(null)}>
              <Glyph name={glyph} size={24} />
              {name}
              {screen === "activity" && waiting.length > 0 && <b aria-label={`${waiting.length} waiting`}>{waiting.length}</b>}
            </a>
          ))}
        </div>
        <button type="button" aria-label="Search" aria-pressed={search} onClick={() => setSearching(search ? null : tab.screen)}>
          <Glyph name="search" size={24} />
        </button>
      </nav>
      {over && (
        <main className={`${styles.page} ${styles.over}`}>
          {over.screen === "stock" && over.id && <Stock symbol={over.id} tab={tab} desk={desk} />}
          {over.screen === "activity" && <Call key={over.id} id={Number(over.id)} tab={tab} />}
          {guru && <GuruPage guru={guru} tab={tab} desk={desk} />}
        </main>
      )}
    </div>
  )
}

/** The iPhone's own app: the same accounts, calls and orders as the Mac, in pages made for a thumb. */
export function PhoneApp() {
  const route = usePhoneRoute()
  const desk = useDesk()
  return (
    <MotionConfig reducedMotion="user">
      <ToastStackProvider duration={6000}>
        <AssistantPanelProvider>
        <CallsProvider route={NO_ROUTE} opens={false} accounts={desk.all} config={desk.config ?? null} ready={desk.engine.state === "running"} status={desk.copying.status} onChanged={desk.accounts.retry}>
          <Away value={desk.copying.away}>
            <Pages route={route} desk={desk} />
          </Away>
        </CallsProvider>
        </AssistantPanelProvider>
        <FillToasts />
      </ToastStackProvider>
    </MotionConfig>
  )
}
