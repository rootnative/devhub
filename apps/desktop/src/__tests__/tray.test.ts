import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { trayIconPath, trayMenu } from '../tray'

const OPEN = { kind: 'action', label: 'Open DevHub', action: 'open' }
const SYNC_NOW = { kind: 'action', label: 'Sync Now', action: 'sync-now' }
const QUIT = { kind: 'action', label: 'Quit DevHub', action: 'quit' }
const SEPARATOR = { kind: 'separator' }

function dailySync(checked: boolean) {
  return {
    kind: 'check',
    label: 'Sync Every Day',
    checked,
    action: 'toggle-daily-sync',
  }
}

describe('trayMenu', () => {
  it('opens the window and syncs first, and quits last', () => {
    expect(trayMenu({ syncing: false, dailySync: false })).toEqual([
      OPEN,
      SYNC_NOW,
      SEPARATOR,
      dailySync(false),
      SEPARATOR,
      QUIT,
    ])
  })

  it('turns Sync Now off while a background sync runs', () => {
    expect(trayMenu({ syncing: true, dailySync: true })).toEqual([
      OPEN,
      {
        kind: 'action',
        label: 'Syncing…',
        action: 'sync-now',
        enabled: false,
      },
      SEPARATOR,
      dailySync(true),
      SEPARATOR,
      QUIT,
    ])
  })

  it('says Quit Now while the app waits for a sync or an install', () => {
    expect(
      trayMenu({ syncing: false, dailySync: false, stopping: true }).at(-1),
    ).toEqual({ kind: 'action', label: 'Quit Now', action: 'quit' })
  })

  it('has the login item where the OS has one', () => {
    expect(
      trayMenu({
        syncing: false,
        dailySync: false,
        login: { checked: true, needsApproval: false },
      }),
    ).toEqual([
      OPEN,
      SYNC_NOW,
      SEPARATOR,
      dailySync(false),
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
      trayMenu({
        syncing: false,
        dailySync: false,
        login: { checked: true, needsApproval: true },
      }),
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
