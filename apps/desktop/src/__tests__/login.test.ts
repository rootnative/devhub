import { describe, expect, it } from 'vitest'
import {
  LOGIN_FLAG,
  loginItemOptions,
  loginItemSupported,
  loginState,
  openedAtLogin,
} from '../login'

describe('loginItemSupported', () => {
  it('is true on macOS and Windows only', () => {
    expect(loginItemSupported('darwin')).toBe(true)
    expect(loginItemSupported('win32')).toBe(true)
    expect(loginItemSupported('linux')).toBe(false)
  })
})

describe('loginItemOptions', () => {
  it('gives the login flag on Windows only', () => {
    expect(loginItemOptions('win32')).toEqual({ args: [LOGIN_FLAG] })
    expect(loginItemOptions('darwin')).toEqual({})
  })
})

describe('openedAtLogin', () => {
  it('reads wasOpenedAtLogin on macOS', () => {
    expect(openedAtLogin('darwin', [], true)).toBe(true)
    expect(openedAtLogin('darwin', [LOGIN_FLAG], false)).toBe(false)
  })

  it('reads the login flag on Windows', () => {
    expect(openedAtLogin('win32', ['DevHub.exe', LOGIN_FLAG], false)).toBe(true)
    expect(openedAtLogin('win32', ['DevHub.exe'], true)).toBe(false)
  })

  it('is false on Linux', () => {
    expect(openedAtLogin('linux', [LOGIN_FLAG], true)).toBe(false)
  })
})

describe('loginState', () => {
  it('follows openAtLogin', () => {
    expect(loginState({ openAtLogin: true, status: 'enabled' })).toEqual({
      checked: true,
      needsApproval: false,
    })
    expect(loginState({ openAtLogin: false })).toEqual({
      checked: false,
      needsApproval: false,
    })
  })

  it('is on and waits while macOS needs the approval of the user', () => {
    expect(
      loginState({ openAtLogin: false, status: 'requires-approval' }),
    ).toEqual({ checked: true, needsApproval: true })
  })
})
