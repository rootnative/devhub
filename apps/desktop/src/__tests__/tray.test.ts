import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { trayIconPath, trayMenu } from '../tray'

describe('trayMenu', () => {
  it('opens the window first, and quits last', () => {
    expect(trayMenu()).toEqual([
      { kind: 'action', label: 'Open DevHub', action: 'open' },
      { kind: 'separator' },
      { kind: 'action', label: 'Quit DevHub', action: 'quit' },
    ])
  })
})

describe('trayIconPath', () => {
  const app = path.join('Applications', 'DevHub.app', 'app.asar')

  it('gives macOS the template image', () => {
    expect(trayIconPath(app, 'darwin')).toBe(
      path.join(app, 'assets', 'tray', 'trayTemplate.png'),
    )
  })

  it.each(['win32', 'linux'] as const)(
    'gives %s the icon in color',
    (platform) => {
      expect(trayIconPath(app, platform)).toBe(
        path.join(app, 'assets', 'tray', 'tray.png'),
      )
    },
  )
})
