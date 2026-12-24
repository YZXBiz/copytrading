import { join } from "node:path"
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, protocol, safeStorage, session, shell } from "electron"
import { autoUpdater } from "electron-updater"
import { CHANNELS, type EngineState, type FillAlert, type Theme, type TradingStatus } from "../../shared/contract"
import { ASSISTANT_EVENT, ASSISTANT_SHORTCUT, COPYING_SHORTCUT, SCREEN_SHORTCUTS } from "../../shared/shortcuts"
import { AgentAccessStore } from "./agents/access"
import { AgentAccessController } from "./agents/controller"
import { PhoneServer } from "./phone"
import { PhoneAccess } from "./phone-access"
import { AlertMonitor } from "./alerts/monitor"
import { StayAwake } from "./awake"
import { CopyingMemory } from "./alerts/watch"
import type { Note } from "./alerts/words"
import { type Api, type Deps, createApi } from "./api"
import { captureWindow } from "./capture"
import { type EngineRoots, resolveRoots } from "./engine/data-root"
import { EngineProcess, engineTarget } from "./engine/launch"
import { superviseEngine } from "./engine/supervise"
import { RuntimePaths } from "./engine/paths"
import { fixtureApi, seedFixturePictures } from "./fixtures"
import { moveKeychainSecrets, securityReader } from "./keychain-move"
import { LOGO_SCHEME, LogoCache } from "./logos"
import { MenuBar } from "./menubar/menubar"
import { toggleAction } from "./menubar/words"
import { PICTURE_SCHEME, PictureIndex } from "./pictures"
import { Prefs } from "./prefs"
import { AccountReaders } from "./readers"
import { RestoreCoordinator } from "./restore"
import { ResumeMarker, resumeCopying, waitsForOwner } from "./resume"
import { SecretStore, redact, redactState } from "./secrets"
import { SetupFile } from "./setup-file"
import { upgradeSavedSetup } from "./setup-upgrade"
import { turnStopsOnOnce } from "./stops-default"
import { CHECK_EVERY_MS, HELP_URL, ISSUES_URL, Updates } from "./update"

// COPYTRADING_CAPTURE_DIR + COPYTRADING_CAPTURE_NAME: save PNGs of the window and quit (npm run capture).
// COPYTRADING_CAPTURE_HASH opens a screen, for example #/gurus.
const captureDir = process.env.COPYTRADING_CAPTURE_DIR
// COPYTRADING_FIXTURES=1 serves the captured account instead of starting an engine.
const fixtures = process.env.COPYTRADING_FIXTURES === "1"
const devServer = process.env.ELECTRON_RENDERER_URL

// The built app runs on the owner's data folder (generation pointer included); COPYTRADING_STATE_ROOT, an
// existing folder under the temp directory, runs it on a throwaway one instead. Dev and tests never get the owner's.
// COPYTRADING_SMOKE=1 (with a state root) quits with 0 once the engine answers and the page loads, 1 otherwise.
const packaged = app.isPackaged && !fixtures
const stateRoot = process.env.COPYTRADING_STATE_ROOT
const smoke = packaged && process.env.COPYTRADING_SMOKE === "1" && stateRoot !== undefined

let roots: EngineRoots | null = null
let rootsError: string | null = null
if (!fixtures) {
  try {
    roots = resolveRoots({ packaged, stateRoot })
    if (roots.userData) app.setPath("userData", roots.userData)
  } catch (error) {
    rootsError = error instanceof Error ? error.message : String(error)
  }
}
// A second copy would fight the first over the engine's data: it quits at once, and the first one comes forward,
// with a new window if the owner had closed it (closing the window leaves the app running).
if (packaged && !app.requestSingleInstanceLock()) app.exit(0)
app.on("second-instance", () => app.isReady() && openWindow())

// The desk opens dark. The saved choice replaces this once the preferences are read, before the window exists, so the page's
// prefers-color-scheme is right at first paint and never flashes light.
nativeTheme.themeSource = "dark"

const engine = new EngineProcess()
let api: Api
let secrets: SecretStore | null = null
// What the api was built from, for the one caller that answers every confirmation itself (copying resumed after an update).
let services: Deps | null = null
// `<active generation>/attachments`: the only place ct-picture:// reads from. It follows a restore's switch of generation.
let attachments: (() => string) | null = null
let agents: AgentAccessController | null = null
let phoneServer: PhoneServer | null = null
let phone: PhoneAccess | null = null
let awake: StayAwake | null = null
// The api with its confirmations asked on the phone instead of this Mac.
let askingApi: ReturnType<typeof createApi>["asking"] | null = null
// Logos for the page and the phone; none in fixture and capture runs, which never reach the network.
let logos: LogoCache | null = null
let monitor: AlertMonitor | null = null
// Why copying did not start again at launch; the paused alert says it.
let notResumed: string | null = null
let restore: Pick<RestoreCoordinator, "activate" | "rollback" | "isRunning"> | null = null
const pictures = new PictureIndex()
let menuBar: MenuBar | null = null
protocol.registerSchemesAsPrivileged([PICTURE_SCHEME, LOGO_SCHEME].map((scheme) => ({ scheme, privileges: { standard: true, secure: true } })))

/** The engine's state as the renderer may see it: a stopped engine's reason is the engine's own stderr. */
const publicState = (): EngineState => redactState(fixtures ? { state: "running" } : engine.state, secrets?.values() ?? [])

const windows = () => BrowserWindow.getAllWindows()

/** Shows the window (opening one if the owner closed it), at `route` if one is named. */
function openWindow(route?: string): void {
  const window = windows()[0] ?? createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
  // The route is built by main from ids, and quoted as a string, so it can only ever set the hash.
  if (route) void window.webContents.executeJavaScript(`location.hash = ${JSON.stringify(route)}`)
}

const shown = new Set<Notification>()
/** A macOS notification with the system sound. Clicking it opens CopyTrading where the news is. */
function notify(note: Note): void {
  // A fill is a toast in every open window; the macOS banner is for when the owner is looking elsewhere.
  if (note.fill && note.route) {
    const alert: FillAlert = { title: note.title, body: note.body, route: note.route }
    windows().forEach((w) => w.webContents.send(CHANNELS.fill, alert))
    phoneServer?.tellFill(alert)
    if (windows().some((w) => w.isFocused())) return
  }
  if (!Notification.isSupported()) return
  // The note's id replaces an earlier banner with the same id instead of stacking another; the thread groups them.
  const notification = new Notification({ id: note.id, groupId: note.thread, title: note.title, body: note.body })
  shown.add(notification)
  notification.on("click", () => openWindow(note.route))
  notification.on("close", () => shown.delete(notification))
  notification.show()
}

/** A native yes/no that the page cannot reach, skip, or reword. Cancel is the default button. */
async function confirm(text: string): Promise<boolean> {
  // macOS shows `message` in bold and `detail` below it.
  const [message = "", ...rest] = text.split("\n\n")
  const options: Electron.MessageBoxOptions = {
    type: "question",
    buttons: ["Cancel", "Confirm"],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    message,
    detail: rest.join("\n\n") || undefined,
  }
  const parent = BrowserWindow.getFocusedWindow() ?? windows()[0]
  const { response } = parent ? await dialog.showMessageBox(parent, options) : await dialog.showMessageBox(options)
  return response === 1
}

/** Where to save a backup, or which one to open: a native dialog the page cannot reach. null for Cancel. */
async function pick(kind: "backup-destination" | "restore-archive"): Promise<string | null> {
  const parent = BrowserWindow.getFocusedWindow() ?? windows()[0]
  const filters = [{ name: "Backup", extensions: ["zip"] }]
  if (kind === "backup-destination") {
    const options = { filters, defaultPath: "CopyTrading-Backup.zip" }
    const { canceled, filePath } = await (parent ? dialog.showSaveDialog(parent, options) : dialog.showSaveDialog(options))
    return canceled || !filePath ? null : filePath
  }
  const options = { filters, properties: ["openFile" as const] }
  const { canceled, filePaths } = await (parent ? dialog.showOpenDialog(parent, options) : dialog.showOpenDialog(options))
  return canceled || !filePaths[0] ? null : filePaths[0]
}

const cipher = {
  encrypt: (text: string) => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("This Mac's secure storage is not available, so keys cannot be saved.")
    return safeStorage.encryptString(text)
  },
  decrypt: (data: Buffer) => safeStorage.decryptString(data),
}

/** Every request answers with the reason the engine is not there. */
const unavailableApi = (reason: string): Api => ({
  read: async () => ({ ok: false, error: reason }),
  act: async () => ({ ok: false, error: reason }),
})

async function startServices(): Promise<Api> {
  if (fixtures) {
    const seeded = seedFixturePictures()
    attachments = () => seeded
    return fixtureApi
  }
  try {
    if (!roots) throw new Error(rootsError ?? "The engine's data folder could not be chosen.")
    const paths = new RuntimePaths(roots.owner)
    const generation = () => paths.activeGeneration().dir
    attachments = () => join(generation(), "attachments")
    secrets = new SecretStore(join(app.getPath("userData"), "secrets.bin"), cipher)
    const setup = new SetupFile(generation)
    // The SwiftUI app's keys come across once, so the owner never types them again. macOS may ask to allow it.
    await moveKeychainSecrets({ setup, secrets, installationId: paths.installationIdentity(), read: securityReader }).catch(() => "unreadable")
    const prefs = new Prefs(paths.owner)
    nativeTheme.themeSource = prefs.get("theme")
    const store = secrets
    const request = (operation: string, params?: Record<string, unknown>) => engine.request(operation, params)
    const readers = new AccountReaders(request, setup, store)
    let upgrading: Promise<void> | null = null
    const upgradeSetup = (): Promise<void> => {
      if (setup.olderVersion() === null) return Promise.resolve()
      if (upgrading) return upgrading
      upgrading = (async () => {
        const outcome = await upgradeSavedSetup({ setup, request })
        if (outcome === "upgraded") {
          await moveKeychainSecrets({ setup, secrets: store, installationId: paths.installationIdentity(), read: securityReader }).catch(() => "unreadable")
        }
      })().finally(() => {
        upgrading = null
      })
      return upgrading
    }
    const startRuntime = async () => {
      await engine.start(engineTarget(paths, packaged ? process.resourcesPath : null))
      if (engine.state.state !== "running") throw new Error(engine.state.state === "stopped" ? engine.state.reason : "The engine did not start.")
      await upgradeSetup().catch((error: unknown) => {
        console.error(`CopyTrading could not upgrade the saved setup: ${error instanceof Error ? error.message : String(error)}`)
      })
      await turnStopsOnOnce({ setup, prefs, request }).catch((error: unknown) => {
        console.error(`CopyTrading could not turn on following the guru's stops: ${error instanceof Error ? error.message : String(error)}`)
      })
      await readers.attach(true) // every start, restarts and restores included: a new engine holds no keys
    }
    const coordinator = new RestoreCoordinator({ paths, request, secrets: () => ({ revision: store.revision, secrets: store.secrets }), stopRuntime: () => engine.stop(), startRuntime })
    // The engine goes down and comes back during a restore, and a gated candidate may report a failure on the way: nothing is
    // watched meanwhile, as AppModel cancels its status tasks, and watching resumes after (unless the app is quitting).
    const unwatched = async <T>(run: () => Promise<T>): Promise<T> => {
      monitor?.stop()
      try {
        return await run()
      } finally {
        if (!stopped) monitor?.start()
      }
    }
    restore = {
      activate: (input) => unwatched(() => coordinator.activate(input)),
      rollback: (candidateId) => unwatched(() => coordinator.rollback(candidateId)),
      get isRunning() {
        return coordinator.isRunning
      },
    }
    phoneServer = new PhoneServer({
      files: join(__dirname, "../renderer"),
      api: (asked) => {
        const { read, act } = askingApi!(asked)
        const learning = async (name: unknown, params: unknown) => {
          const result = await read(name, params)
          if (result.ok) pictures.learn(result.value)
          return result
        }
        return { read: learning, act }
      },
      state: publicState,
      picture: (id) => pictures.respond(join(generation(), "attachments"), `${PICTURE_SCHEME}://${id}`),
      logo: (symbol) => logos?.respond(`${LOGO_SCHEME}://${symbol}`) ?? new Response(null, { status: 404 }),
      paired: { get: () => prefs.get("phone"), set: (paired) => prefs.set("phone", paired) },
      onPaired: () => notify({ id: "phone-paired", thread: "phone", route: "#/settings/phone", title: "Your phone is connected", body: "It can now copy calls, sell, pause and start copying. If this wasn't you, press Forget in Settings, then Phone." }),
    })
    phone = new PhoneAccess(prefs, phoneServer)
    awake = new StayAwake(() => prefs.get("copying_was_on") || prefs.get("phone_on"))
    awake.start()
    agents = new AgentAccessController(new AgentAccessStore(paths.owner), paths.controlSocket, request)
    const memory = new CopyingMemory(
      prefs.get("copying_was_on"),
      (on) => {
        prefs.set("copying_was_on", on)
        // Once copying runs again, why it did not resume at launch no longer applies.
        if (on) notResumed = null
      },
      (at) => {
        // Seen running, even when it was never seen paused in between (a Start pressed before the first check).
        notResumed = null
        prefs.set("copying_seen_at", at.toISOString())
      },
    )
    monitor = new AlertMonitor({
      request,
      notify,
      fillsOn: () => prefs.get("fill_alerts"),
      guruName: (id) => setup.load()?.configuration.profiles.find((p) => p.guru_id === id)?.display_name ?? null,
      hasSetup: () => setup.load() !== null,
      whyPaused: () => notResumed,
      lastCopyingAt: () => prefs.get("copying_seen_at"),
      accountIds: () => setup.load()?.configuration.accounts.map((a) => a.id) ?? [],
      memory,
    })
    // An engine that dies while the app runs is started again, as ProcessSupervisor does; copying resumes if it was on.
    superviseEngine(engine, {
      restart: startRuntime,
      busy: () => stopped || restore?.isRunning === true,
      wasCopying: () => memory.wasOn,
      onRestarted: (copying) => {
        if (!copying) return
        void resumeSaved().then((why) => why && notify({ id: "copying-not-resumed", thread: "copying-stopped", route: "#/accounts", title: "Copying is paused", body: `The engine restarted after a problem, but copying did not resume: ${why}` }))
      },
      onGaveUp: (reason) => notify({ id: "engine-stopped", thread: "engine", route: "#/accounts", title: "The engine stopped", body: `${redact(reason, store.values())}\n\nCopying is paused. Quit and reopen CopyTrading to try again.` }),
    })
    // Agents and notifications start with the engine, and the engine starts in the background so the window is not kept waiting.
    const wasCopying = memory.wasOn
    void startRuntime()
      .then(() => agents?.start())
      .then(() => void phone?.start()) // not waited for: Tailscale may be slow, and copying does not need it
      .then(() => resumeAtLaunch(wasCopying))
      .then(() => monitor?.start())
      .catch((error: unknown) => engine.fail(error instanceof Error ? error.message : String(error)))
    services = { engine, setup, secrets, confirm, diagnosticsDir: paths.logs, pick, agents, phone, restore, prefs, readers, upgradeSetup, whyPaused: () => notResumed }
    const { asking, ...own } = createApi(services)
    askingApi = asking
    return own
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    engine.fail(reason)
    return unavailableApi(reason)
  }
}

function registerIpc(): void {
  ipcMain.handle(CHANNELS.read, async (_event, name: unknown, params: unknown) => {
    const result = await api.read(name, params)
    if (result.ok) pictures.learn(result.value)
    return result
  })
  ipcMain.handle(CHANNELS.act, async (_event, name: unknown, params: unknown) => {
    const result = await api.act(name, params)
    // The choice is saved by the api; the window follows it here, live.
    if (name === "setTheme" && result.ok) nativeTheme.themeSource = result.value as Theme
    if (name === "setMenuBar" && result.ok) menuBar?.apply()
    // ⌘K has no form to show why a start failed, so main says it in the same native dialog the menu bar item uses.
    if (name === "startCopying" && !result.ok) void report("Copying did not start", result)
    return result
  })
  ipcMain.handle(CHANNELS.state, publicState)
  engine.onState(() => {
    windows().forEach((w) => w.webContents.send(CHANNELS.stateChanged, publicState()))
    phoneServer?.tellState()
  })
}

function createWindow(): BrowserWindow {
  // A capture is one tall page unless COPYTRADING_CAPTURE_SIZE=<width>x<height> asks for a window's size.
  const [sizeWidth, sizeHeight] = (process.env.COPYTRADING_CAPTURE_SIZE ?? "").split("x").map(Number)
  const window = new BrowserWindow({
    width: sizeWidth || 1280,
    height: sizeHeight || (captureDir ? 1700 : 860),
    show: !captureDir && !smoke,
    title: "CopyTrading",
    // A capture may be as narrow as a phone.
    minWidth: captureDir ? 0 : 980,
    minHeight: captureDir ? 0 : 640,
    // A hidden title bar: the traffic lights sit in the page's own strip of tabs. The window's colour is the page's, so it never flashes.
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 15 },
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0c0c0c" : "#ededed",
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: !captureDir,
      offscreen: Boolean(captureDir),
    },
  })
  // The window only ever shows the app itself: no popups, no navigating away.
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
  window.webContents.on("will-navigate", (event) => event.preventDefault())
  // Fixture mode pins the page's clock to when the data was captured: posts expire with their trading day.
  const now = fixtures ? "2026-11-03T21:00:00Z" : undefined
  const hash = process.env.COPYTRADING_CAPTURE_HASH ?? ""
  if (devServer) void window.loadURL(`${devServer}${now ? `?now=${now}` : ""}${hash}`)
  else void window.loadFile(join(__dirname, "../renderer/index.html"), { query: now ? { now } : undefined, hash })
  if (captureDir) captureWindow(window, captureDir, process.env.COPYTRADING_CAPTURE_NAME ?? "window", process.env.COPYTRADING_CAPTURE_CLICK)
  return window
}

/** Copying is on now: the engine says running or degraded. */
async function copyingNow(): Promise<boolean> {
  try {
    const { trading } = (await engine.request("get_trading_status")) as { trading: { state: string } }
    return trading.state === "running" || trading.state === "degraded"
  } catch {
    return false
  }
}

/** The app menu, built with the app and again once updates run (only then does it offer "Check for Updates…"). The shortcuts work with the window closed. */
function buildAppMenu(checkForUpdates?: () => void): void {
  const assistant = () => {
    const window = windows()[0]
    if (window) void window.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent(${JSON.stringify(ASSISTANT_EVENT)}))`)
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: "about" },
          ...(checkForUpdates ? [{ label: "Check for Updates…", click: checkForUpdates }] : []),
          { type: "separator" },
          { label: "Settings…", accelerator: "Command+,", click: () => openWindow("#/settings") },
          { type: "separator" },
          { role: "hide" },
          { role: "hideOthers" },
          { role: "unhide" },
          { type: "separator" },
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      { role: "viewMenu" },
      {
        label: "Go",
        submenu: [
          ...SCREEN_SHORTCUTS.filter((s) => s.key !== ",").map((s) => ({ label: s.title, accelerator: `Command+${s.key}`, click: () => openWindow(s.hash) })),
          { type: "separator" },
          { label: "Assistant", accelerator: `Command+${ASSISTANT_SHORTCUT.toUpperCase()}`, click: assistant },
          { type: "separator" },
          { label: "Pause All or Start Copying", accelerator: COPYING_SHORTCUT.accelerator, click: () => void toggleCopying() },
        ],
      },
      { role: "windowMenu" },
      {
        role: "help",
        submenu: [
          { label: "CopyTrading Help", click: () => void shell.openExternal(HELP_URL) },
          { label: "Report a problem", click: () => void shell.openExternal(ISSUES_URL) },
        ],
      },
    ]),
  )
}

/**
 * A native alert as a sheet on the window. With no window open it would be app-modal on macOS, which stops the main
 * process (the agent socket, the menu bar, alerts) until someone clicks it; a notification asks instead, and clicking
 * it opens the window and runs `again`. null when no window answered.
 */
async function sheet(options: Electron.MessageBoxOptions, again?: () => void): Promise<number | null> {
  const parent = BrowserWindow.getFocusedWindow() ?? windows()[0]
  if (parent) return (await dialog.showMessageBox(parent, options)).response
  if (Notification.isSupported()) {
    const notification = new Notification({ title: options.message, body: options.detail ?? "" })
    shown.add(notification)
    notification.on("click", () => {
      openWindow()
      again?.()
    })
    notification.on("close", () => shown.delete(notification))
    notification.show()
  }
  return null
}

/** Looks for updates on GitHub Releases (app-update.yml in the bundle), as Sparkle did; offers them in a native dialog. */
function startUpdates(marker: ResumeMarker): void {
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  // Every release is a developer preview, and GitHub marks those as prereleases.
  autoUpdater.allowPrerelease = true
  const updates = new Updates(
    autoUpdater,
    {
      offer: async (version, note) => {
        const options: Electron.MessageBoxOptions = { type: "question", buttons: ["Later", "Install and Restart"], defaultId: 1, cancelId: 0, noLink: true, message: `CopyTrading ${version} is available.`, detail: note ?? undefined }
        return (await sheet(options, () => void updates.check(true))) === 1
      },
      tell: (message) => void sheet({ type: "info", message }),
    },
    copyingNow,
    () => {
      const saved = services?.setup.load()
      return saved ? waitsForOwner(saved.configuration) : []
    },
    (on) => (on ? marker.set() : void marker.take()),
  )
  buildAppMenu(() => void updates.check(true))
  setTimeout(() => void updates.check(), 30_000)
  setInterval(() => void updates.check(), CHECK_EVERY_MS)
}

/** Starts the saved setup with the Start button's checks, every confirmation answered yes (the owner agreed to an update, or copying was on). Resolves with why it did not, or null. */
async function resumeSaved(): Promise<string | null> {
  if (!services) return "There is nothing to resume."
  const setup = services.setup
  const autoConfirmed = createApi({ ...services, confirm: async () => true })
  return resumeCopying(autoConfirmed, () => setup.load(), (ms) => new Promise((done) => setTimeout(done, ms)))
}

/** Tells the owner a request from the menu bar did not go through; declining its confirmation says nothing. */
async function report(what: string, result: { ok: boolean; error?: string; cancelled?: true }): Promise<void> {
  if (!result.ok && !result.cancelled) await sheet({ type: "error", message: what, detail: result.error })
}

// Pause all and Start copying's own requests, so main asks with the same native confirmations the window's buttons show.
const pauseCopying = async () => report("Copying did not pause", await api.act("pauseTrading", undefined))
const startCopying = async () => report("Copying did not start", await api.act("startCopying", undefined))

/** ⌥⌘P: Pause while copying runs, Start while it is off, decided by the engine's own reading as the menu bar item's toggle is. */
async function toggleCopying(): Promise<void> {
  const engine = publicState()
  const status = engine.state === "running" ? await api.read("getStatus", undefined).catch(() => null) : null
  const action = toggleAction(engine, status?.ok ? (status.value as TradingStatus) : null)
  if (!action) return
  // The confirmation is a sheet on the window, so the window comes forward first.
  openWindow()
  await (action === "pause" ? pauseCopying() : startCopying())
}

/** The menu bar item. It asks through the same api, and so the same native confirmations, as the window's own buttons. */
function createMenuBar(): MenuBar {
  return new MenuBar({
    api,
    engine: publicState,
    mode: () => services?.prefs.get("menu_bar") ?? "balance",
    skipped: () => (services ? new Set(Object.keys(services.prefs.get("skipped_calls"))) : null),
    hasSetup: () => {
      try {
        return Boolean(services?.setup.load())
      } catch {
        return false
      }
    },
    redact: (text) => redact(text, secrets?.values() ?? []),
    open: openWindow,
    pause: pauseCopying,
    start: startCopying,
    quit: () => app.quit(),
  })
}

/**
 * Copying comes back by itself when it was on as the app last stopped (a reboot, a crash, a quit) or the owner agreed to an
 * update; a pause the owner chose stays paused, and so does a setup with a live account set to wait after a restart.
 * It runs before the alerts start, so if it does not start the alerts say copying is paused, and why.
 */
async function resumeAtLaunch(wasCopying: boolean): Promise<void> {
  if (!packaged) return
  const updated = new ResumeMarker(join(app.getPath("userData"), "resume-copying")).take()
  // A throwaway state root is a test run: only an agreed update resumes there.
  if (!updated && !(wasCopying && !stateRoot)) return
  notResumed = await resumeSaved()
}

/** Copying runs only while the app does, so it opens at login. Asked once: if the owner removes it from Login Items, it stays removed. */
function openAtLogin(prefs: Prefs): void {
  if (prefs.get("login_item_set")) return
  try {
    app.setLoginItemSettings({ openAtLogin: true })
    prefs.set("login_item_set", true)
  } catch (error) {
    console.error(`CopyTrading could not add itself to Login Items: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** COPYTRADING_SMOKE: the page loaded, its bridge is there, and the engine answered; says so and quits. */
function runSmoke(window: BrowserWindow): void {
  const finish = (code: number, line: string) => {
    ;(code ? console.error : console.log)(line)
    process.exitCode = code
    app.quit()
  }
  const loaded = new Promise<void>((done) => window.webContents.once("did-finish-load", () => done()))
  const answered = new Promise<string | null>((done) => {
    const check = (state: EngineState) => (state.state === "running" ? done(null) : state.state === "stopped" ? done(state.reason) : undefined)
    check(engine.state)
    engine.onState(check)
  })
  void Promise.all([loaded, answered]).then(async ([, reason]) => {
    if (reason) return finish(1, `smoke failed: the engine stopped: ${reason}`)
    const bridge = await window.webContents.executeJavaScript("typeof window.copytrading?.read?.getStatus")
    if (bridge !== "function") return finish(1, "smoke failed: the page has no engine bridge")
    finish(0, `smoke ok: version ${app.getVersion()}, engine running on ${roots?.owner}`)
  })
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, answer) => answer(permission === "clipboard-sanitized-write")) // Copy buttons, and nothing else
  api = await startServices()
  protocol.handle(PICTURE_SCHEME, (request) => (attachments ? pictures.respond(attachments(), request.url) : new Response(null, { status: 404 })))
  const pixels = (png: Buffer) => {
    const image = nativeImage.createFromBuffer(png)
    return { ...image.getSize(), data: image.toBitmap() }
  }
  logos = fixtures ? null : new LogoCache(join(app.getPath("userData"), "logos"), undefined, undefined, pixels)
  protocol.handle(LOGO_SCHEME, (request) => logos?.respond(request.url) ?? new Response(null, { status: 404 }))
  registerIpc()
  buildAppMenu()
  const window = createWindow()
  if (smoke) return runSmoke(window)
  if (!captureDir) (menuBar = createMenuBar()).apply()
  if (!packaged) return
  const marker = new ResumeMarker(join(app.getPath("userData"), "resume-copying"))
  if (!stateRoot && services) openAtLogin(services.prefs)
  // A throwaway folder is a test run: it never offers an update.
  if (!stateRoot) startUpdates(marker)
})
// Closing the window leaves copying, the agent socket and the notifications running, as the SwiftUI app does; quitting stops them.
app.on("window-all-closed", () => {
  if (captureDir) app.quit()
})
app.on("activate", () => {
  if (api && !windows().length) createWindow()
})

const RESTORE_WAIT_MS = 120_000

/** Waits for a restore that is under way, since the engine stops and restarts inside it. */
async function restoreSettled(): Promise<void> {
  const deadline = Date.now() + RESTORE_WAIT_MS
  while (restore?.isRunning && Date.now() < deadline) await new Promise((done) => setTimeout(done, 100))
}

// Quitting stops the agent socket first (nothing new reaches the engine), then waits for the engine to exit as
// ProcessSupervisor.stop does: it may cancel working orders, so the app does not go until it has.
let stopped = false
app.on("before-quit", (event) => {
  if (stopped) return
  event.preventDefault()
  stopped = true
  monitor?.stop()
  menuBar?.remove()
  void (async () => {
    await agents?.stop()
    await phone?.stop()
    await restoreSettled()
    await engine.stop()
    awake?.stop()
    roots?.cleanup()
  })().finally(() => app.quit())
})
