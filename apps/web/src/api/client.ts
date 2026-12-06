import type { Host } from '../logic/host'

export type ApiResult<T> =
  { kind: 'ok'; value: T } | { kind: 'error'; message: string }

// The desktop app starts devhub ui itself, so its user has no URL to open.
const QUIT_AND_OPEN = 'Quit DevHub, and then open it again.'

export function noToken(host: Host): string {
  return host === 'desktop'
    ? `This page has no token. ${QUIT_AND_OPEN}`
    : 'This page has no token. Open the URL that devhub ui printed in the terminal.'
}

export function tokenRefused(host: Host): string {
  return host === 'desktop'
    ? `DevHub did not accept the token of this page. ${QUIT_AND_OPEN}`
    : 'DevHub did not accept the token of this page. Each run of devhub ui makes a new token. Open the URL that devhub ui printed in the terminal.'
}

export function noAnswer(host: Host): string {
  return host === 'desktop'
    ? `DevHub does not answer. ${QUIT_AND_OPEN}`
    : 'DevHub does not answer. Run devhub ui again, and open the URL that it prints.'
}

export type FetchInit = {
  method?: 'POST'
  headers: Record<string, string>
  body?: string
}

export type Fetcher = (
  input: string,
  init: FetchInit,
) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>

/** Reads one API route with the token of this devhub ui run. */
export function getJson<T>(
  route: string,
  token: string,
  host: Host,
  fetcher: Fetcher = fetch,
): Promise<ApiResult<T>> {
  return call(
    route,
    { headers: { Authorization: `Bearer ${token}` } },
    host,
    fetcher,
  )
}

/**
 * Sends `body` as JSON to one API route. The browser adds the `Origin`
 * header that the server checks.
 */
export function postJson<T>(
  route: string,
  token: string,
  host: Host,
  body: unknown,
  fetcher: Fetcher = fetch,
): Promise<ApiResult<T>> {
  return call(
    route,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    host,
    fetcher,
  )
}

async function call<T>(
  route: string,
  init: FetchInit,
  host: Host,
  fetcher: Fetcher,
): Promise<ApiResult<T>> {
  let response
  try {
    response = await fetcher(route, init)
  } catch {
    return { kind: 'error', message: noAnswer(host) }
  }
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = undefined
  }
  if (response.ok) {
    return { kind: 'ok', value: body as T }
  }
  return { kind: 'error', message: errorMessage(response.status, body, host) }
}

/** The message of a failed call: the text of the CLI when the body has one. */
export function errorMessage(
  status: number,
  body: unknown,
  host: Host,
): string {
  if (status === 401) {
    return tokenRefused(host)
  }
  if (
    typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'string'
  ) {
    return body.error
  }
  return `DevHub answered with HTTP ${status}.`
}
