import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { patiently } from "./patience"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function page() {
  const listeners = new Set<() => void>()
  return {
    hidden: false,
    addEventListener: (_: string, run: () => void) => void listeners.add(run),
    removeEventListener: (_: string, run: () => void) => void listeners.delete(run),
    show(this: { hidden: boolean }) {
      this.hidden = false
      for (const run of [...listeners]) run()
    },
  } as unknown as Document & { hidden: boolean; show: () => void }
}

describe("patiently", () => {
  it("does not call the Mac away for a line that is back in a few seconds", async () => {
    const ask = vi.fn().mockRejectedValueOnce(new Error("lost")).mockRejectedValueOnce(new Error("lost")).mockResolvedValue("here")
    const answer = patiently(ask, page())
    await vi.advanceTimersByTimeAsync(1500)
    expect(await answer).toBe("here")
    expect(ask).toHaveBeenCalledTimes(3)
  })

  it("gives up after about ten seconds", async () => {
    const answer = expect(patiently(() => Promise.reject(new Error("lost")), page())).rejects.toThrow("lost")
    await vi.advanceTimersByTimeAsync(11_000)
    await answer
  })

  it("waits out the background, then starts counting afresh", async () => {
    const phone = page()
    phone.hidden = true
    let back = false
    const ask = vi.fn(() => (back ? Promise.resolve("here") : Promise.reject(new Error("cut"))))
    const answer = patiently(ask, phone)
    await vi.advanceTimersByTimeAsync(3_600_000)
    expect(ask).toHaveBeenCalledOnce()
    phone.show()
    await vi.advanceTimersByTimeAsync(5000)
    back = true
    await vi.advanceTimersByTimeAsync(1000)
    expect(await answer).toBe("here")
  })
})
