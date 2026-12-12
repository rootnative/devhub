import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  Notification,
  session,
  shell,
  Tray,
  type MenuItemConstructorOptions,
} from 'electron'
import { desktopPageUrl } from './announcement'
import { THEME_COOKIE, frameOptions, themeSource } from './chrome'
import {
  devhubBin,
  startSyncChild,
  startUiChild,
  type SyncChild,
  type UiChild,
} from './child'
import { startDailySync, type DailySync } from './daily-sync'
import {
  LOGIN_ITEMS_URL,
  loginItemOptions,
  loginItemSupported,
  loginState,
  openedAtLogin,
} from './login'
import { allowPermission, decideNavigation } from './navigation'
import { syncNotice, type Notice } from './notice'
import {
  DEFAULT_SETTINGS,
  readSettings,
  settingsFile,
  writeSettings,
  type AppSettings,
} from './settings'
import {
  QUIT_NOW_BUTTON,
  WAIT_NOTICE_DELAY_MS,
  quitStep,
  waitDialog,
} from './quit'
import { childEnv } from './shell-env'
import { readSyncOutcome } from './sync-outcome'
import {
  trayIconPath,
  trayMenu,
  type TrayAction,
  type TrayItem,
  type TrayState,
} from './tray'

app.enableSandbox()

let child: UiChild | undefined
let stopping = false
let mainWindow: BrowserWindow | undefined
// A module value, so the garbage collector keeps the icon.
let tray: Tray | undefined
let quitting = false
let childEnvironment: NodeJS.ProcessEnv | undefined
let settings: AppSettings = DEFAULT_SETTINGS
let syncChild: SyncChild | undefined
let dailySync: DailySync | undefined
// Each shown notice, so the garbage collector keeps it until a click or a
// close, and the click still reaches the app.
const notices = new Set<Notification>()

// One app runs at a time, so one devhub ui child serves one window. A second
// start shows the window of the first.
if (app.requestSingleInstanceLock()) {
  app.whenReady().then(start, (error: unknown) => fail(String(error)))
} else {
  app.quit()
}

app.on('second-instance', () => void showWindow())

// macOS: an open of the app from Finder or Spotlight while the window is
// hidden.
app.on('activate', () => void showWindow())

app.on('window-all-closed', () => {
  app.quit()
})

// The child waits while a sync or an install runs, the same as after Ctrl+C
// on `devhub ui`. The app quits when the child has exited. A second quit
// stops the child at once, the same as a second Ctrl+C.
app.on('before-quit', (event) => {
  quitting = true
  // The next sync takes the stale lock, and downloads an incomplete build
  // again, so a background sync can stop at once.
  syncChild?.process.kill()
  dailySync?.stop()
  const ui = child
  const step = quitStep({
    childRunning: ui !== undefined && !ui.exited(),
    stopping,
  })
  if (step === 'quit' || ui === undefined) {
    return
  }
  event.preventDefault()
  if (step === 'stop-now') {
    stopNow(ui)
    return
  }
  stopping = true
  updateTrayMenu()
  process.stderr.write('Stopping devhub ui.\n')
  const notice = setTimeout(() => void askToQuitNow(ui), WAIT_NOTICE_DELAY_MS)
  ui.process.once('exit', () => {
    clearTimeout(notice)
    app.quit()
  })
  if (!ui.process.kill()) {
    clearTimeout(notice)
    app.quit()
  }
})

/**
 * A signal that the child cannot catch. An incomplete download stays, and
 * the next sync downloads it again.
 */
function stopNow(ui: UiChild): void {
  const { pid } = ui.process
  if (pid === undefined || ui.exited()) {
    return
  }
  process.stderr.write('Stopping devhub ui now.\n')
  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    // The child exited in the meantime.
  }
}

async function askToQuitNow(ui: UiChild): Promise<void> {
  if (ui.exited()) {
    return
  }
  const options = waitDialog()
  const { response } =
    mainWindow?.isVisible() === true
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options)
  if (response === QUIT_NOW_BUTTON) {
    stopNow(ui)
  }
}

async function start(): Promise<void> {
  // A start at login opens the app in the tray, with no window.
  const visible = !openedAtLogin(
    process.platform,
    process.argv,
    app.getLoginItemSettings().wasOpenedAtLogin,
  )
  if (!visible) {
    app.dock?.hide()
  }
  const [env, , saved] = await Promise.all([
    childEnv(process.platform, process.env, (line) =>
      process.stderr.write(`${line}\n`),
    ),
    followThemeChoice(),
    readSettings(settingsPath()),
  ])
  childEnvironment = env
  settings = saved
  child = startUiChild(devhubBin(), env)
  let url: string
  try {
    url = (await child.announcement).url
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
    return
  }
  const stderrAtStart = child.stderr()
  child.process.on('exit', (code) => {
    if (!stopping) {
      fail(
        `devhub ui exited with code ${code}.\n\n${child?.stderr().slice(stderrAtStart.length).trim() ?? ''}`,
      )
    }
  })
  openWindow(desktopPageUrl(url), visible)
  createTray()
  dailySync = startDailySync({
    now: () => new Date(),
    enabled: () => settings.dailySync,
    lastSyncAt: () => settings.lastSyncAt,
    sync: () => runBackgroundSync(false),
  })
}

function settingsPath(): string {
  return settingsFile(app.getPath('userData'))
}

async function saveSettings(next: AppSettings): Promise<void> {
  settings = next
  try {
    await writeSettings(settingsPath(), next)
  } catch (error) {
    process.stderr.write(
      `DevHub cannot save its settings: ${error instanceof Error ? error.message : String(error)}\n`,
    )
  }
}

/**
 * Runs `devhub sync --all --json` in the background. A run that another sync
 * stopped (exit code 3) does not count, so the next check tries again.
 * `manual`: the user chose Sync Now.
 */
async function runBackgroundSync(manual: boolean): Promise<void> {
  if (syncChild !== undefined || childEnvironment === undefined) {
    return
  }
  syncChild = startSyncChild(devhubBin(), childEnvironment)
  updateTrayMenu()
  try {
    const { code, stdout, stderr } = await syncChild.done
    if (quitting) {
      return
    }
    const outcome = readSyncOutcome(code, stdout, stderr)
    notify(syncNotice(outcome, manual))
    if (outcome.kind === 'busy') {
      process.stderr.write(
        'Another sync runs now. The background sync tries again at the next check.\n',
      )
      return
    }
    await saveSettings({ ...settings, lastSyncAt: new Date().toISOString() })
  } finally {
    syncChild = undefined
    updateTrayMenu()
  }
}

/** A click opens the window, and loads the page again for the new builds. */
function notify(notice: Notice | undefined): void {
  if (notice === undefined || !Notification.isSupported()) {
    return
  }
  const notification = new Notification(notice)
  notification.on('click', () => {
    notices.delete(notification)
    mainWindow?.webContents.reload()
    void showWindow()
  })
  notification.on('close', () => notices.delete(notification))
  notices.add(notification)
  notification.show()
}

async function toggleDailySync(): Promise<void> {
  await saveSettings({ ...settings, dailySync: !settings.dailySync })
  updateTrayMenu()
  await dailySync?.check()
}

function createTray(): void {
  tray = new Tray(trayIconPath(app.getAppPath(), process.platform))
  tray.setToolTip('DevHub by Root Native')
  updateTrayMenu()
  // macOS opens the menu on a click. Windows and Linux open it on a right
  // click, so there a click shows the window.
  if (process.platform !== 'darwin') {
    tray.on('click', () => void showWindow())
  }
}

/**
 * The menu reads the login item from the OS each time it changes, so the
 * menu shows what the OS does, not a copy.
 */
function updateTrayMenu(): void {
  tray?.setContextMenu(
    Menu.buildFromTemplate(trayMenu(trayState()).map(menuItem)),
  )
}

function trayState(): TrayState {
  const state: TrayState = {
    syncing: syncChild !== undefined,
    dailySync: settings.dailySync,
    stopping,
  }
  if (loginItemSupported(process.platform)) {
    state.login = loginState(
      app.getLoginItemSettings(loginItemOptions(process.platform)),
    )
  }
  return state
}

function menuItem(item: TrayItem): MenuItemConstructorOptions {
  switch (item.kind) {
    case 'separator':
      return { type: 'separator' }
    case 'check':
      return {
        type: 'checkbox',
        label: item.label,
        checked: item.checked,
        click: () => runTrayAction(item.action),
      }
    case 'action':
      return {
        label: item.label,
        enabled: item.enabled ?? true,
        click: () => runTrayAction(item.action),
      }
  }
}

function runTrayAction(action: TrayAction): void {
  switch (action) {
    case 'open':
      void showWindow()
      return
    case 'quit':
      app.quit()
      return
    case 'sync-now':
      void runBackgroundSync(true)
      return
    case 'toggle-daily-sync':
      void toggleDailySync()
      return
    case 'toggle-login':
      app.setLoginItemSettings({
        openAtLogin: !trayState().login?.checked,
        ...loginItemOptions(process.platform),
      })
      updateTrayMenu()
      return
    case 'approve-login':
      void shell.openExternal(LOGIN_ITEMS_URL)
      return
  }
}

/** The Dock icon of macOS goes with the window. */
function hideWindow(): void {
  mainWindow?.hide()
  app.dock?.hide()
}

async function showWindow(): Promise<void> {
  if (mainWindow === undefined) {
    return
  }
  // The window comes to the front only after the Dock icon is back.
  await app.dock?.show()
  mainWindow.show()
  mainWindow.focus()
}

/**
 * The page keeps its theme choice in a cookie. The app follows the cookie, so
 * the window buttons on Windows and Linux, and System on the page, agree
 * with the choice. The page gets no Node API for it.
 */
async function followThemeChoice(): Promise<void> {
  const { cookies } = session.defaultSession
  try {
    const [saved] = await cookies.get({ name: THEME_COOKIE })
    nativeTheme.themeSource = themeSource(saved?.value)
  } catch {
    // No cookie store yet. The window follows the OS until a choice.
  }
  cookies.on('changed', (_event, cookie, cause, removed) => {
    // A new value removes the old cookie first, with the cause "overwrite".
    if (cookie.name !== THEME_COOKIE || (removed && cause === 'overwrite')) {
      return
    }
    nativeTheme.themeSource = themeSource(removed ? undefined : cookie.value)
  })
}

function openWindow(url: string, visible: boolean): void {
  const window = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 640,
    minHeight: 480,
    show: false,
    title: 'DevHub by Root Native',
    ...frameOptions(process.platform, nativeTheme.shouldUseDarkColors),
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  const onThemeUpdated = () => {
    const frame = frameOptions(
      process.platform,
      nativeTheme.shouldUseDarkColors,
    )
    window.setBackgroundColor(frame.backgroundColor)
    // setTitleBarOverlay exists on Windows and Linux only.
    if (process.platform !== 'darwin') {
      window.setTitleBarOverlay(frame.titleBarOverlay)
    }
  }
  nativeTheme.on('updated', onThemeUpdated)
  window.once('closed', () => nativeTheme.off('updated', onThemeUpdated))
  // A close hides the window, and the app stays in the tray for the work in
  // the background. Quit DevHub and Command-Q quit.
  window.on('close', (event) => {
    if (!quitting) {
      event.preventDefault()
      hideWindow()
    }
  })
  if (visible) {
    window.once('ready-to-show', () => window.show())
  }
  window.webContents.on('will-navigate', (event, target) => {
    const decision = decideNavigation(url, target)
    if (decision === 'allow') {
      return
    }
    event.preventDefault()
    if (decision === 'external') {
      void shell.openExternal(target)
    }
  })
  // The server never sends a redirect, so a redirect away from the page is
  // blocked, and does not open in the browser.
  window.webContents.on('will-redirect', (event) => {
    if (decideNavigation(url, event.url) !== 'allow') {
      event.preventDefault()
    }
  })
  session.defaultSession.setPermissionRequestHandler(
    (_contents, permission, callback, details) => {
      callback(allowPermission(url, permission, details.requestingUrl))
    },
  )
  session.defaultSession.setPermissionCheckHandler(
    (_contents, permission, requestingOrigin) =>
      allowPermission(url, permission, requestingOrigin),
  )
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    if (decideNavigation(url, target) === 'external') {
      void shell.openExternal(target)
    }
    return { action: 'deny' }
  })
  void window.loadURL(url)
  mainWindow = window
}

function fail(message: string): void {
  dialog.showErrorBox('DevHub cannot start', message)
  app.quit()
}
