import type { Host } from '../logic/host'
import type { ApiStreamLine } from './types'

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

export type StreamFetcher = (
  input: string,
  init: FetchInit,
) => Promise<Pick<Response, 'ok' | 'status' | 'json' | 'body'>>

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

/**
 * Gives the launch code of the URL one time, and gets the token. The call
 * has no token, so the server accepts only the code.
 */
export function postLaunch(
  code: string,
  host: Host,
  fetcher: Fetcher = fetch,
): Promise<ApiResult<{ token: string }>> {
  return call(
    '/api/launch',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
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

/**
 * Sends `body` as JSON to a route that streams, and reads its NDJSON answer.
 * `onProgress` gets each progress line when it comes. The result is in the
 * last line, because the head of the answer goes out before the first line.
 */
export async function postStream<T>(
  route: string,
  token: string,
  host: Host,
  body: unknown,
  onProgress: (text: string) => void,
  fetcher: StreamFetcher = fetch,
): Promise<ApiResult<T>> {
  let response
  try {
    response = await fetcher(route, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson',
      },
      body: JSON.stringify(body),
    })
  } catch {
    return { kind: 'error', message: noAnswer(host) }
  }
  // A refusal before the route, for example a token that the server does not
  // accept, is plain JSON with its own status.
  if (!response.ok) {
    let failed: unknown
    try {
      failed = await response.json()
    } catch {
      failed = undefined
    }
    return {
      kind: 'error',
      message: errorMessage(response.status, failed, host),
    }
  }
  if (response.body === null) {
    return { kind: 'error', message: noAnswer(host) }
  }
  let result: ApiResult<T> | undefined
  try {
    await readLines(response.body, (text) => {
      const line = parseStreamLine(text)
      if (line?.type === 'progress') {
        onProgress(line.text)
      } else if (line?.type === 'result') {
        result =
          line.status >= 200 && line.status < 300
            ? { kind: 'ok', value: line.body as T }
            : {
                kind: 'error',
                message: errorMessage(line.status, line.body, host),
              }
      }
    })
  } catch {
    return { kind: 'error', message: noAnswer(host) }
  }
  // No result line: the server stopped before the end of the work.
  return result ?? { kind: 'error', message: noAnswer(host) }
}

/** Calls `onLine` for each line of the stream that is not empty. */
export async function readLines(
  stream: ReadableStream<Uint8Array>,
  onLine: (line: string) => void,
): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    rest += decoder.decode(value, { stream: !done })
    const lines = rest.split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) {
      if (line !== '') {
        onLine(line)
      }
    }
    if (done) {
      break
    }
  }
  if (rest !== '') {
    onLine(rest)
  }
}

/** A line of a type that the page does not know gives `undefined`. */
export function parseStreamLine(text: string): ApiStreamLine | undefined {
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return undefined
  }
  if (value.type === 'progress' && 'text' in value) {
    return typeof value.text === 'string'
      ? { type: 'progress', text: value.text }
      : undefined
  }
  if (value.type === 'result' && 'status' in value) {
    return typeof value.status === 'number'
      ? {
          type: 'result',
          status: value.status,
          body: 'body' in value ? value.body : undefined,
        }
      : undefined
  }
  return undefined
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
