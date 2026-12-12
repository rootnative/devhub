import { describe, expect, it } from 'vitest'
import { allowPermission, decideNavigation } from '../navigation'

const PAGE = 'http://127.0.0.1:51234/#token=abc'

describe('decideNavigation', () => {
  it('allows the origin of the page', () => {
    expect(decideNavigation(PAGE, 'http://127.0.0.1:51234/')).toBe('allow')
    expect(decideNavigation(PAGE, 'http://127.0.0.1:51234/#token=xyz')).toBe(
      'allow',
    )
    expect(decideNavigation(PAGE, 'http://127.0.0.1:51234/api/builds')).toBe(
      'allow',
    )
  })

  it('opens a web link to another origin in the browser', () => {
    expect(decideNavigation(PAGE, 'https://expo.dev/')).toBe('external')
    expect(decideNavigation(PAGE, 'http://127.0.0.1:51235/')).toBe('external')
    expect(decideNavigation(PAGE, 'http://localhost:51234/')).toBe('external')
  })

  it('blocks every other URL', () => {
    expect(decideNavigation(PAGE, 'file:///etc/passwd')).toBe('block')
    expect(decideNavigation(PAGE, 'javascript:alert(1)')).toBe('block')
    expect(decideNavigation(PAGE, 'devhub://sync')).toBe('block')
    expect(decideNavigation(PAGE, 'not a url')).toBe('block')
    expect(decideNavigation('not a url', 'https://expo.dev/')).toBe('block')
  })
})

describe('allowPermission', () => {
  it('gives the page the clipboard write of its Copy button', () => {
    expect(
      allowPermission(
        PAGE,
        'clipboard-sanitized-write',
        'http://127.0.0.1:51234/',
      ),
    ).toBe(true)
    expect(
      allowPermission(
        PAGE,
        'clipboard-sanitized-write',
        'http://127.0.0.1:51234',
      ),
    ).toBe(true)
  })

  it('refuses each other permission, also to the page', () => {
    for (const permission of [
      'clipboard-read',
      'notifications',
      'media',
      'geolocation',
      'openExternal',
      'fullscreen',
      'unknown',
    ]) {
      expect(allowPermission(PAGE, permission, 'http://127.0.0.1:51234/')).toBe(
        false,
      )
    }
  })

  it('refuses a permission to another origin', () => {
    expect(
      allowPermission(PAGE, 'clipboard-sanitized-write', 'https://expo.dev/'),
    ).toBe(false)
    expect(
      allowPermission(
        PAGE,
        'clipboard-sanitized-write',
        'http://127.0.0.1:51235/',
      ),
    ).toBe(false)
    expect(
      allowPermission(PAGE, 'clipboard-sanitized-write', 'not a url'),
    ).toBe(false)
  })
})
