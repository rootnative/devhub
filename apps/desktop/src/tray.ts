import path from 'node:path'

export type TrayAction = 'open' | 'quit'

export type TrayItem =
  { kind: 'action'; label: string; action: TrayAction } | { kind: 'separator' }

/** The items of the tray menu, from top to bottom. */
export function trayMenu(): TrayItem[] {
  return [
    { kind: 'action', label: 'Open DevHub', action: 'open' },
    { kind: 'separator' },
    { kind: 'action', label: 'Quit DevHub', action: 'quit' },
  ]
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
