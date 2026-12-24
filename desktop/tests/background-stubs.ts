import type { AgentAccess, PhoneState } from "../shared/contract"
import type { Deps } from "../electron/main/api"
import { Prefs } from "../electron/main/prefs"

export const NO_PHONE: PhoneState = { on: false, url: null, code: null, paired_at: null, problem: null }

/** The agent socket, restore and preferences a test of something else does not use: they answer, and do nothing. */
export function unusedBackground(dir: string): Pick<Deps, "agents" | "phone" | "restore" | "prefs" | "readers"> {
  return {
    readers: { attach: async () => {} },
    phone: { state: () => NO_PHONE, set: async () => NO_PHONE, newCode: () => NO_PHONE, forget: () => NO_PHONE },
    agents: {
      state: () => ({ access: "off", listening: false, problem: null }),
      set: async (access: AgentAccess) => ({ access, listening: access !== "off", problem: null }),
    },
    restore: { activate: async () => ({ status: "restored" }), rollback: async () => {} },
    prefs: new Prefs(dir),
  }
}
