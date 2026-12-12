export const TOKEN_KEY = 'devhub-token'

/**
 * The token of this devhub ui run. A new URL from the terminal brings a new
 * token in the fragment, and it wins over the stored one. The page keeps the
 * token in sessionStorage, so a reload works after the fragment is gone.
 *
 * On Linux, devhub ui opens the browser with a launch code in place of the
 * token. The page gives the code to the server one time for the token.
 */
export function resolveToken(
  hash: string,
  stored: string | null,
): { token: string | undefined; launch?: string; fromHash: boolean } {
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const fromHash = fragment.get('token')
  if (fromHash) {
    return { token: fromHash, fromHash: true }
  }
  const launch = fragment.get('launch')
  if (launch) {
    return { token: undefined, launch, fromHash: true }
  }
  return { token: stored || undefined, fromHash: false }
}
