import { MotionConfig } from "motion/react"
import { CallsProvider } from "@/features/activity/calls-store"
import { AssistantPanelProvider } from "@/features/assistant/assistant-panel"
import { ToastStackProvider } from "@/components/arc/toast-stack/toast-stack"
import { AppFrame } from "@/features/shell/AppFrame"
import { FillToasts } from "@/features/shell/FillToasts"
import { useRoute } from "@/features/shell/route"
import { SCREENS } from "@/features/shell/screens"
import { useDesk } from "@/features/shell/use-desk"

export default function App() {
  const route = useRoute()
  const { engine, accounts, config, live, old, copying, all } = useDesk()
  const selectedAccountId = route.screen === "accounts" ? (route.id ?? live[0]?.account_id ?? null) : null

  return (
    <MotionConfig reducedMotion="user">
      <ToastStackProvider duration={6000}>
        <AssistantPanelProvider>
          <CallsProvider route={route} opens accounts={all} config={config ?? null} ready={engine.state === "running"} status={copying.status} onChanged={accounts.retry}>
            <AppFrame route={route} accounts={accounts} live={live} old={old} setup={config} selectedAccountId={selectedAccountId} copying={copying}>
              {SCREENS[route.screen].render({ route: route.screen === "accounts" && !route.id ? { ...route, id: selectedAccountId } : route, accounts })}
            </AppFrame>
          </CallsProvider>
        </AssistantPanelProvider>
        <FillToasts />
      </ToastStackProvider>
    </MotionConfig>
  )
}
