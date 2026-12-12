import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'

export const LOOPBACK = '127.0.0.1'

export function createToken(): string {
  return randomBytes(32).toString('base64url')
}

export function serverOrigin(port: number): string {
  return `http://${LOOPBACK}:${port}`
}

/** The one API call with no token: the page gives a launch code for it. */
export const LAUNCH_ROUTE = '/api/launch'

/** A launch code works only for this time after devhub ui starts. */
export const LAUNCH_CODE_LIFETIME_MS = 60_000

export type GuardRequest = {
  method: string
  /** `true` for a path under `/api/`. */
  api: boolean
  /** `true` for `LAUNCH_ROUTE`. */
  launch?: boolean
  headers: IncomingHttpHeaders
}

export type Refusal = { status: 401 | 403; message: string }

/**
 * Checks a request before the server reads its body. Every request must
 * name the server in `Host`, which stops a DNS rebinding attack. An API
 * call must have the token. A POST must come from the page, with JSON.
 */
export function refusal(
  request: GuardRequest,
  { port, token }: { port: number; token: string },
): Refusal | undefined {
  const host = `${LOOPBACK}:${port}`
  if (request.headers.host !== host) {
    return {
      status: 403,
      message: `DevHub accepts only requests to ${host}. Open the URL that devhub ui printed.`,
    }
  }
  if (!request.api) {
    return undefined
  }
  if (
    request.launch !== true &&
    !hasToken(request.headers.authorization, token)
  ) {
    return {
      status: 401,
      message:
        'The request has no valid token. Open the URL that devhub ui printed.',
    }
  }
  if (request.method !== 'POST') {
    return undefined
  }
  const origin = serverOrigin(port)
  if (request.headers.origin !== origin) {
    return {
      status: 403,
      message: `DevHub accepts a POST request only from the page at ${origin}.`,
    }
  }
  if (mediaType(request.headers['content-type']) !== 'application/json') {
    return {
      status: 403,
      message: 'A POST request must have the type application/json.',
    }
  }
  return undefined
}

function hasToken(header: string | undefined, token: string): boolean {
  const match = /^Bearer (\S+)$/.exec(header ?? '')
  return match?.[1] !== undefined && sameSecret(match[1], token)
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export type LaunchCode = { code: string; expiresAt: number; used: boolean }

/**
 * A launch code gives the token one time, and only before `expiresAt`. On
 * Linux, another user of the computer can read the arguments of a process,
 * so `devhub ui` opens the browser with a launch code, not the token. A code
 * that somebody reads later is of no use.
 */
export function launchRefusal(
  launch: LaunchCode | undefined,
  given: unknown,
  now: number,
): string | undefined {
  if (
    launch === undefined ||
    typeof given !== 'string' ||
    !sameSecret(given, launch.code)
  ) {
    return 'DevHub did not accept the code of this link. Open the URL that devhub ui printed in the terminal.'
  }
  if (launch.used) {
    return 'This link opened DevHub one time already, and it works only one time. Open the URL that devhub ui printed in the terminal. If you did not open this link before, another program on this computer used it: stop devhub ui, and then start it again.'
  }
  if (now > launch.expiresAt) {
    return `This link works only in the first ${LAUNCH_CODE_LIFETIME_MS / 1000} seconds after devhub ui starts. Open the URL that devhub ui printed in the terminal.`
  }
  return undefined
}

function mediaType(header: string | undefined): string {
  return (header ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
}
