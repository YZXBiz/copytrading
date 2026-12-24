import { type ChildProcess, spawn } from "node:child_process"

const CHECK_MS = 5000

/**
 * Keeps this Mac awake while `wanted`: the display may sleep and the screen may lock, but posts are still read, orders placed and the phone
 * answered. Plugged in, a closed lid keeps it awake too; on battery, macOS sleeps with a closed lid whatever an app asks.
 * macOS's own tool does it because Electron can only stop idle sleep. It ends with this app (`-w`), a crash included.
 */
export class StayAwake {
  private tool: ChildProcess | null = null
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly wanted: () => boolean,
    private readonly begin: () => ChildProcess = () => spawn("/usr/bin/caffeinate", ["-i", "-s", "-w", String(process.pid)], { stdio: "ignore" }),
  ) {}

  start(): void {
    this.check()
    this.timer ??= setInterval(() => this.check(), CHECK_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.tool?.kill()
    this.tool = null
  }

  private check(): void {
    if (this.wanted() === (this.tool !== null)) return
    if (this.tool) {
      this.tool.kill()
      this.tool = null
      return
    }
    const tool = (this.tool = this.begin())
    const gone = () => void (this.tool === tool && (this.tool = null)) // the next check begins it again
    tool.once("error", gone)
    tool.once("exit", gone)
  }
}
