import path from 'node:path'
import type { LoginState } from './login'

export type TrayAction =
  | 'open'
  | 'sync-now'
  | 'toggle-daily-sync'
  | 'toggle-login'
  | 'approve-login'
  | 'quit'

export type TrayItem =
  | { kind: 'action'; label: string; action: TrayAction; enabled?: boolean }
  | { kind: 'check'; label: string; checked: boolean; action: TrayAction }
  | { kind: 'separator' }

export type TrayState = {
  /** A background sync runs now. */
  syncing: boolean
  dailySync: boolean
  /** `undefined` where the OS has no login item for the app. */
  login?: LoginState
  /** The app waits for a sync or an install before it quits. */
  stopping?: boolean
}

/** The items of the tray menu, from top to bottom. */
export function trayMenu(state: TrayState): TrayItem[] {
  const items: TrayItem[] = [
    { kind: 'action', label: 'Open DevHub', action: 'open' },
    state.syncing
      ? {
          kind: 'action',
          label: 'Syncing…',
          action: 'sync-now',
          enabled: false,
        }
      : { kind: 'action', label: 'Sync Now', action: 'sync-now' },
    { kind: 'separator' },
    {
      kind: 'check',
      label: 'Sync Every Day',
      checked: state.dailySync,
      action: 'toggle-daily-sync',
    },
  ]
  if (state.login !== undefined) {
    items.push({
      kind: 'check',
      label: 'Open at Login',
      checked: state.login.checked,
      action: 'toggle-login',
    })
    if (state.login.needsApproval) {
      items.push({
        kind: 'action',
        label: 'Allow in Login Items…',
        action: 'approve-login',
      })
    }
  }
  items.push(
    { kind: 'separator' },
    {
      kind: 'action',
      label: state.stopping ? 'Quit Now' : 'Quit DevHub',
      action: 'quit',
    },
  )
  return items
}

/**
 * The tray icon in the folder of the app. macOS paints a template image in
 * the color of the menu bar. Windows and Linux show the icon in color.
 */
export function trayIconPath(
  appPath: string,
  platform: NodeJS.Platform,
): string {
  const file = platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'
  return path.join(appPath, 'assets', 'tray', file)
}
