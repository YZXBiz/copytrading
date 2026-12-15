import { describe, expect, it } from "vitest"
import type { TradingConfiguration } from "../shared/contract"
import { startText } from "../electron/main/confirmations"

describe("startText", () => {
  const setup = (environment: string, notification?: object) =>
    ({ accounts: [{ id: "a", environment }], profiles: [{ guru_id: "g", profile_revision: "r", display_name: "Guru" }], routes: [{ guru_id: "g", profile_revision: "r", connections: [{ account_id: "a" }] }], notification }) as unknown as TradingConfiguration

  it("warns before real money starts with no phone alerts, and only then", () => {
    expect(startText(setup("live"))).toMatch(/real money\.\n\nPhone alerts are off/)
    expect(startText(setup("live", { service: "telegram", chat_id: "1" }))).not.toMatch(/Phone alerts/)
    expect(startText(setup("paper"))).not.toMatch(/Phone alerts/)
  })
})
