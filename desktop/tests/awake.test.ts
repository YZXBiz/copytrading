import { EventEmitter } from "node:events"
import type { ChildProcess } from "node:child_process"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { StayAwake } from "../electron/main/awake"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it("keeps the Mac awake exactly while it is wanted, and again if macOS's tool ends", () => {
  const begun: (EventEmitter & { kill: ReturnType<typeof vi.fn> })[] = []
  let wanted = false
  const awake = new StayAwake(() => wanted, () => {
    begun.push(Object.assign(new EventEmitter(), { kill: vi.fn() }))
    return begun.at(-1) as unknown as ChildProcess
  })
  awake.start()
  expect(begun).toHaveLength(0)
  wanted = true
  vi.advanceTimersByTime(15_000)
  expect(begun).toHaveLength(1)
  begun[0]!.emit("exit")
  vi.advanceTimersByTime(5000)
  expect(begun).toHaveLength(2)
  wanted = false
  vi.advanceTimersByTime(5000)
  expect(begun[1]!.kill).toHaveBeenCalledOnce()
  wanted = true
  vi.advanceTimersByTime(5000)
  awake.stop()
  expect(begun[2]!.kill).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(60_000)
  expect(begun).toHaveLength(3)
})
