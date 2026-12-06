/**
 * The argument that the login item gives on Windows, so a start at login
 * opens the app in the tray. macOS tells the app with `wasOpenedAtLogin`.
 */
export const LOGIN_FLAG = '--opened-at-login'

/** The Login Items pane of System Settings, macOS 13 and later. */
export const LOGIN_ITEMS_URL =
  'x-apple.systempreferences:com.apple.LoginItems-Settings.extension'

/** Electron has a login item on macOS and Windows only. */
export function loginItemSupported(platform: NodeJS.Platform): boolean {
  return platform === 'darwin' || platform === 'win32'
}

/**
 * The options of the login item, the same for the read and the write. On
 * Windows, the read compares the arguments too.
 */
export function loginItemOptions(platform: NodeJS.Platform): {
  args?: string[]
} {
  return platform === 'win32' ? { args: [LOGIN_FLAG] } : {}
}

export function openedAtLogin(
  platform: NodeJS.Platform,
  argv: readonly string[],
  wasOpenedAtLogin: boolean,
): boolean {
  if (platform === 'darwin') {
    return wasOpenedAtLogin
  }
  return platform === 'win32' && argv.includes(LOGIN_FLAG)
}

export type LoginState = { checked: boolean; needsApproval: boolean }

/**
 * The check item of the tray. On macOS 13 and later, the user can have to
 * allow the item in System Settings first. The item is then on, and waits.
 */
export function loginState(settings: {
  openAtLogin: boolean
  status?: string
}): LoginState {
  const needsApproval = settings.status === 'requires-approval'
  return { checked: settings.openAtLogin || needsApproval, needsApproval }
}
