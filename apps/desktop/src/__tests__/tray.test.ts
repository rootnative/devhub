import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { trayIconPath, trayMenu } from '../tray'

const OPEN = { kind: 'action', label: 'Open DevHub', action: 'open' }
const QUIT = { kind: 'action', label: 'Quit DevHub', action: 'quit' }
const SEPARATOR = { kind: 'separator' }

describe('trayMenu', () => {
  it('opens the window first, and quits last', () => {
    expect(trayMenu({})).toEqual([OPEN, SEPARATOR, QUIT])
  })

  it('has the login item where the OS has one', () => {
    expect(
      trayMenu({ login: { checked: true, needsApproval: false } }),
    ).toEqual([
      OPEN,
      SEPARATOR,
      {
        kind: 'check',
        label: 'Open at Login',
        checked: true,
        action: 'toggle-login',
      },
      SEPARATOR,
      QUIT,
    ])
  })

  it('links to the Login Items pane while macOS needs the approval', () => {
    expect(
      trayMenu({ login: { checked: true, needsApproval: true } }),
    ).toContainEqual({
      kind: 'action',
      label: 'Allow in Login Items…',
      action: 'approve-login',
    })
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
