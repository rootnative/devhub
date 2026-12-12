/**
 * What the window does with a navigation or a new window that the page
 * asks for. The page lives on one origin, the `devhub ui` server. A link to
 * another origin opens in the default browser when it is a web link, and
 * nothing happens for any other URL.
 */
export type NavigationDecision = 'allow' | 'external' | 'block'

export function decideNavigation(
  pageUrl: string,
  target: string,
): NavigationDecision {
  let page: URL
  let next: URL
  try {
    page = new URL(pageUrl)
    next = new URL(target)
  } catch {
    return 'block'
  }
  if (next.origin === page.origin) {
    return 'allow'
  }
  if (next.protocol === 'http:' || next.protocol === 'https:') {
    return 'external'
  }
  return 'block'
}

/** The browser permissions that the page uses: Copy of the store folder. */
const PAGE_PERMISSIONS: ReadonlySet<string> = new Set([
  'clipboard-sanitized-write',
])

/**
 * `true` when the window gives `permission` to a request from
 * `requestingUrl`, a URL or an origin. Only the page gets a permission, and
 * only one that it uses.
 */
export function allowPermission(
  pageUrl: string,
  permission: string,
  requestingUrl: string,
): boolean {
  if (!PAGE_PERMISSIONS.has(permission)) {
    return false
  }
  try {
    return new URL(requestingUrl).origin === new URL(pageUrl).origin
  } catch {
    return false
  }
}
