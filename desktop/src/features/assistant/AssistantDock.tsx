import { useState, useSyncExternalStore } from "react"
import type { TradingConfiguration } from "../../../shared/contract"
import { navigate, useRoute } from "@/features/shell/route"
import { useResult } from "@/lib/use-result"
import { AssistantPanel } from "./AssistantPanel"
import { useAssistantPanel } from "./assistant-panel"
import { assistantContext, assistantGurus, hasModel, suggestions } from "./context"
import { useAssistant } from "./use-assistant"

const subscribeWidth = (onChange: () => void) => {
  window.addEventListener("resize", onChange)
  return () => window.removeEventListener("resize", onChange)
}
const windowWidth = () => window.innerWidth

/** 28rem where there is room, a share of the window where there is not; wide is 40rem. */
const dockWidth = (wide: boolean, viewport: number) => Math.round(Math.min(wide ? 640 : 448, viewport * (wide ? 0.6 : 0.45)))

/** The Assistant, docked beside the page: closed until it is asked for, and the page narrows to make room. The conversation lives here, so closing the panel keeps it. */
export function AssistantDock() {
  const { open, setOpen } = useAssistantPanel()
  const [wide, onWide] = useState(false)
  const width = dockWidth(wide, useSyncExternalStore(subscribeWidth, windowWidth, () => 1280))
  const route = useRoute()
  const assistant = useAssistant()

  // Read again each time the panel opens, so a model set up in Connections is seen.
  const model = useResult(async () => {
    const { read } = window.copytrading
    const [setup, secrets] = await Promise.all([read.getSetup(), read.getSecretStatus()])
    if (!setup.ok) return setup
    if (!secrets.ok) return secrets
    return { ok: true as const, value: { setup: setup.value?.configuration ?? null, hasModel: hasModel(setup.value, secrets.value) } }
  }, `model:${open}`)

  const configuration: TradingConfiguration | null = model.status === "ready" ? model.data.setup : null
  const gurus = assistantGurus(configuration)
  const guru = (route.screen === "gurus" && gurus.find((g) => g.id === route.id)?.name) || gurus[0]?.name || null
  const ready = model.status === "ready" && model.data.hasModel
  const ask = (text: string) => void assistant.ask(text, assistantContext(route, configuration), ready)

  return (
    <AssistantPanel
      model={model}
      ready={ready}
      provider={configuration?.provider ?? null}
      suggestions={suggestions(route.screen, guru, configuration !== null)}
      assistant={assistant}
      open={open}
      width={width}
      wide={wide}
      onWide={onWide}
      onOpenChange={setOpen}
      onAsk={ask}
      onOpenConnections={() => (setOpen(false), navigate("settings", "connections"))}
    />
  )
}
