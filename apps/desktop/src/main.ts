import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  session,
  shell,
  Tray,
  type MenuItemConstructorOptions,
} from 'electron'
import { desktopPageUrl } from './announcement'
import { THEME_COOKIE, frameOptions, themeSource } from './chrome'
import { devhubBin, startUiChild, type UiChild } from './child'
import { decideNavigation } from './navigation'
import { childEnv } from './shell-env'
import { trayIconPath, trayMenu, type TrayAction, type TrayItem } from './tray'

app.enableSandbox()

let child: UiChild | undefined
let stopping = false
let mainWindow: BrowserWindow | undefined
// A module value, so the garbage collector keeps the icon.
let tray: Tray | undefined
let quitting = false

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
// on `devhub ui`. The app quits when the child has exited.
app.on('before-quit', (event) => {
  quitting = true
  if (child === undefined || child.exited()) {
    return
  }
  event.preventDefault()
  if (stopping) {
    return
  }
  stopping = true
  process.stderr.write('Stopping devhub ui.\n')
  child.process.once('exit', () => app.quit())
  if (!child.process.kill()) {
    app.quit()
  }
})

async function start(): Promise<void> {
  const [env] = await Promise.all([
    childEnv(process.platform, process.env, (line) =>
      process.stderr.write(`${line}\n`),
    ),
    followThemeChoice(),
  ])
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
  openWindow(desktopPageUrl(url))
  createTray()
}

function createTray(): void {
  tray = new Tray(trayIconPath(app.getAppPath(), process.platform))
  tray.setToolTip('DevHub by Root Native')
  tray.setContextMenu(Menu.buildFromTemplate(trayMenu().map(menuItem)))
  // macOS opens the menu on a click. Windows and Linux open it on a right
  // click, so there a click shows the window.
  if (process.platform !== 'darwin') {
    tray.on('click', () => void showWindow())
  }
}

function menuItem(item: TrayItem): MenuItemConstructorOptions {
  if (item.kind === 'separator') {
    return { type: 'separator' }
  }
  return { label: item.label, click: () => runTrayAction(item.action) }
}

function runTrayAction(action: TrayAction): void {
  switch (action) {
    case 'open':
      void showWindow()
      return
    case 'quit':
      app.quit()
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

function openWindow(url: string): void {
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
  window.once('ready-to-show', () => window.show())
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
