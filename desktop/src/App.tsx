import { useEffect } from "react"
import { MotionConfig } from "motion/react"
import type { AccountOverview } from "../shared/contract"
import { followSkipped } from "@/features/account/skipped-calls"
import { CallsProvider } from "@/features/activity/calls-store"
import { AssistantPanelProvider } from "@/features/assistant/assistant-panel"
import { ToastStackProvider } from "@/components/arc/toast-stack/toast-stack"
import { AppFrame } from "@/features/shell/AppFrame"
import { FillToasts } from "@/features/shell/FillToasts"
import { useEngineState } from "@/features/shell/engine-state"
import { splitRecords } from "@/features/shell/records"
import { useRoute } from "@/features/shell/route"
import { SCREENS } from "@/features/shell/screens"
import { useCopyingStatus } from "@/features/shell/use-copying-status"
import { useResult } from "@/lib/use-result"

/** The same empty list each time, so nothing redraws while the accounts are read. */
const NONE: AccountOverview[] = []

export default function App() {
  const route = useRoute()
  useEffect(() => {
    const following = followSkipped()
    return () => void following.then((stop) => stop())
  }, [])
  const engine = useEngineState()
  // Reads again when the engine finishes starting, then every 5 s: balance, holdings and copying state move on their own.
  const accounts = useResult(() => window.copytrading.read.getAccounts(), `accounts:${engine.state}`, 5000)
  // The saved setup says which accounts are live; the rest are records left from earlier runs.
  const setup = useResult(() => window.copytrading.read.getSetup(), `setup:${engine.state}`, 5000)
  const config = setup.status === "ready" ? (setup.data?.configuration ?? null) : undefined
  const { live, old } = splitRecords(accounts.status === "ready" ? accounts.data.items : [], config)
  const selectedAccountId = route.screen === "accounts" ? (route.id ?? live[0]?.account_id ?? null) : null

  const copying = useCopyingStatus(engine, live)
  const all = accounts.status === "ready" ? accounts.data.items : NONE

  return (
    <MotionConfig reducedMotion="user">
      <ToastStackProvider duration={6000}>
        <CallsProvider route={route} accounts={all} config={config ?? null} ready={engine.state === "running"} status={copying.status} onChanged={accounts.retry}>
          <AssistantPanelProvider>
            <AppFrame route={route} accounts={accounts} live={live} old={old} setup={config} selectedAccountId={selectedAccountId} copying={copying}>
              {SCREENS[route.screen].render({ route: route.screen === "accounts" && !route.id ? { ...route, id: selectedAccountId } : route, accounts })}
            </AppFrame>
          </AssistantPanelProvider>
        </CallsProvider>
        <FillToasts />
      </ToastStackProvider>
    </MotionConfig>
  )
}
