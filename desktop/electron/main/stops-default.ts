import type { TradingConfiguration } from "../../shared/contract"

interface Parts {
  setup: {
    olderVersion(): number | null
    load(): { configuration: TradingConfiguration; pending_activation: unknown } | null
    saveLimits(configuration: TradingConfiguration, revision: string): void
  }
  prefs: { get(key: "stops_turned_on"): boolean; set(key: "stops_turned_on", value: boolean): void }
  request: (operation: string, params?: Record<string, unknown>) => Promise<unknown>
}

/**
 * "Follow the guru's stops" is on unless the owner turns it off. A setup saved while it was off by default
 * holds `false` (or nothing) that nobody chose, so it is turned on once, after the engine is up and before
 * copying resumes. A setup that cannot be changed yet (an earlier version, a start still unconfirmed) is
 * left for the next launch.
 */
export async function turnStopsOnOnce({ setup, prefs, request }: Parts): Promise<void> {
  if (prefs.get("stops_turned_on") || setup.olderVersion() !== null) return
  const saved = setup.load()
  if (saved?.pending_activation) return
  if (saved && saved.configuration.accounts.some((account) => !account.policy.follow_stops)) {
    const configuration: TradingConfiguration = {
      ...saved.configuration,
      accounts: saved.configuration.accounts.map((account) => ({ ...account, policy: { ...account.policy, follow_stops: true } })),
    }
    const reply = (await request("update_account_limits", { configuration })) as { revision?: unknown }
    if (typeof reply.revision !== "string") throw new Error("The engine did not return a setup revision.")
    setup.saveLimits(configuration, reply.revision)
  }
  prefs.set("stops_turned_on", true)
}
