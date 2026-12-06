import path from 'node:path'
import type { LoginState } from './login'

export type TrayAction = 'open' | 'quit' | 'toggle-login' | 'approve-login'

export type TrayItem =
  | { kind: 'action'; label: string; action: TrayAction }
  | { kind: 'check'; label: string; checked: boolean; action: TrayAction }
  | { kind: 'separator' }

export type TrayState = {
  /** `undefined` where the OS has no login item for the app. */
  login?: LoginState
}

/** The items of the tray menu, from top to bottom. */
export function trayMenu(state: TrayState): TrayItem[] {
  const items: TrayItem[] = [
    { kind: 'action', label: 'Open DevHub', action: 'open' },
  ]
  if (state.login !== undefined) {
    items.push(
      { kind: 'separator' },
      {
        kind: 'check',
        label: 'Open at Login',
        checked: state.login.checked,
        action: 'toggle-login',
      },
    )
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
    { kind: 'action', label: 'Quit DevHub', action: 'quit' },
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
