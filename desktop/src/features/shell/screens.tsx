import type { ReactNode } from "react"
import type { Icon } from "@/lib/icon"
import { BankIcon } from "@/components/icons/BankIcon"
import { ChartLineIcon } from "@/components/icons/ChartLineIcon"
import { Message01Icon } from "@/components/icons/Message01Icon"
import { Rocket01Icon } from "@/components/icons/Rocket01Icon"
import { Settings02Icon } from "@/components/icons/Settings02Icon"
import { UserGroupIcon } from "@/components/icons/UserGroupIcon"
import type { AccountOverviewPage } from "../../../shared/contract"
import { AccountsScreen } from "@/features/account/AccountsScreen"
import { CallsScreen } from "@/features/activity/CallsScreen"
import { GettingStartedScreen } from "@/features/getting-started/GettingStartedScreen"
import { GurusScreen } from "@/features/gurus/GurusScreen"
import { SettingsScreen } from "@/features/settings/SettingsScreen"
import { StockScreen } from "@/features/stock/StockScreen"
import type { Loaded } from "@/lib/use-result"
import type { Route, ScreenId } from "./route"

export interface ScreenProps {
  route: Route
  accounts: Loaded<AccountOverviewPage> & { retry: () => void }
}

interface Screen {
  title: string
  icon: Icon
  render: (props: ScreenProps) => ReactNode
}

/**
 * Every screen, in one table. To port one, replace its `render` with the real component (see README.md);
 * nothing else in the shell changes. The tabs and ⌘K read `title` and `icon` from here.
 */
export const SCREENS: Record<ScreenId, Screen> = {
  accounts: {
    title: "Accounts",
    icon: BankIcon,
    render: ({ route, accounts }) => (
      <AccountsScreen
        accounts={accounts}
        selectedAccountId={route.id}
        onRefresh={accounts.retry}
      />
    ),
  },
  // Reached from a holding or a ticker, so it is not in the icon strip or ⌘K (`NAV_SCREEN_IDS`).
  stock: { title: "Stock", icon: ChartLineIcon, render: ({ route, accounts }) => <StockScreen symbol={route.id} accounts={accounts} onRefresh={accounts.retry} /> },
  gurus: { title: "Gurus", icon: UserGroupIcon, render: ({ route, accounts }) => <GurusScreen guruId={route.id} accounts={accounts} /> },
  activity: { title: "Calls", icon: Message01Icon, render: () => <CallsScreen /> },
  "getting-started": { title: "Getting Started", icon: Rocket01Icon, render: () => <GettingStartedScreen /> },
  settings: { title: "Settings", icon: Settings02Icon, render: ({ route, accounts }) => <SettingsScreen page={route.id} sheet={route.sub} accounts={accounts} /> },
}
