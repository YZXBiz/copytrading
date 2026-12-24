import { PhoneIcon } from "@/components/icons/PhoneIcon"
import type { ReactNode } from "react"
import { AnimatePresence } from "motion/react"
import { ArchiveIcon } from "@/components/icons/ArchiveIcon"
import { BotIcon } from "@/components/icons/BotIcon"
import { Clock01Icon } from "@/components/icons/Clock01Icon"
import { HistoryIcon } from "@/components/icons/HistoryIcon"
import { Plug01Icon } from "@/components/icons/Plug01Icon"
import { ScrollTextIcon } from "@/components/icons/ScrollTextIcon"
import type { AccountOverviewPage } from "../../../shared/contract"
import desk from "@/components/desk/desk.module.css"
import { ConnectionsScreen } from "@/features/connections/ConnectionsScreen"
import { ConnectionsBar } from "@/features/connections/StartBar"
import { derive } from "@/features/connections/derive"
import { useSetup } from "@/features/connections/setup-store"
import type { Icon } from "@/lib/icon"
import type { Loaded } from "@/lib/use-result"
import { AgentsPage } from "./AgentsPage"
import { PhonePage } from "./PhonePage"
import { BackupsPage } from "./BackupsPage"
import { GeneralPage } from "./GeneralPage"
import { LogsPage } from "./LogsPage"
import { OldRecordsPage } from "./OldRecordsPage"
import { usePendingRequests } from "./use-pending-requests"
import styles from "./settings.module.css"

type Accounts = Loaded<AccountOverviewPage> & { retry: () => void }

const PAGES: { id: string; label: string; description: string; icon: Icon; render: (accounts: Accounts, sheet: string | null) => ReactNode }[] = [
  { id: "connections", label: "Connections", description: "Each Connect checks its service before anything is saved.", icon: Plug01Icon, render: (_, sheet) => <ConnectionsScreen sheet={sheet} /> },
  { id: "general", label: "General", description: "How times show, and what tells you about trades.", icon: Clock01Icon, render: () => <GeneralPage /> },
  { id: "agents", label: "Agent access", description: "What agents may do, and what they asked for.", icon: BotIcon, render: () => <AgentsPage /> },
  { id: "phone", label: "Phone", description: "Answer calls from your iPhone.", icon: PhoneIcon, render: () => <PhonePage /> },
  { id: "backups", label: "Backups", description: "Back up your records, or restore from a backup.", icon: ArchiveIcon, render: () => <BackupsPage /> },
  { id: "logs", label: "Logs", description: "What the engine recorded on this Mac.", icon: ScrollTextIcon, render: () => <LogsPage /> },
  { id: "old-records", label: "Old records", description: "Records of accounts no longer in your setup.", icon: HistoryIcon, render: (accounts) => <OldRecordsPage accounts={accounts} /> },
]

const pageOf = (id: string | null) => PAGES.find((p) => p.id === id) ?? PAGES[0]!

/** The pages of Settings for the list beside it, each with whether something in it waits: unsaved edits in Connections, requests in Agent access. */
export function useSettingsPages(open: string | null) {
  const derived = derive(useSetup())
  const requests = usePendingRequests()
  return PAGES.map(({ id, label, icon }) => ({ id, label, icon, open: pageOf(open).id === id, waits: id === "connections" ? derived?.hasUnsaved === true : id === "agents" && requests > 0 }))
}

/** One page of Settings (the route's second segment), with the setup bar floating over Connections. */
export function SettingsScreen({ page, sheet, accounts }: { page: string | null; sheet: string | null; accounts: Accounts }) {
  const setup = useSetup()
  const derived = derive(setup)
  const current = pageOf(page)
  const bar = current.id === "connections" && derived !== null
  return (
    <>
      <header className={desk.bar}>
        <h1>{current.label}</h1>
        <span className={styles.about}>{current.description}</span>
      </header>
      <div className={desk.scroll} key={current.id}>
        <div className={styles.sheet} data-bar={bar || undefined}>
          {current.render(accounts, sheet)}
        </div>
      </div>
      <div className={styles.dock}>
        <AnimatePresence>{bar && <ConnectionsBar key="bar" s={setup} derived={derived} />}</AnimatePresence>
      </div>
    </>
  )
}
