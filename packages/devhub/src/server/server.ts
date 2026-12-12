import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import {
  createServer,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type ServerResponse,
} from 'node:http'
import type { AddressInfo } from 'node:net'
import type { CliContext } from '../cli/context'
import { unexpected } from '../flow/result'
import {
  API_ROUTES,
  apiError,
  type ApiResponse,
  type ApiStreamLine,
} from './api'
import { contentType, pageFile } from './files'
import { isRecord } from '../store/files'
import {
  LAUNCH_CODE_LIFETIME_MS,
  LAUNCH_ROUTE,
  LOOPBACK,
  launchRefusal,
  refusal,
  serverOrigin,
  type LaunchCode,
} from './guard'

export type UiServerOptions = {
  /** `0`: a free port that the OS selects. */
  port: number
  token: string
  /** A code that the page can give one time for the token. */
  launchCode?: string
  /** The folder of the built page. */
  files: string
  context: CliContext
}

export type UiServer = {
  /** The URL of the page, with the token in the fragment. */
  url: string
  /** With `launchCode`: the URL of the page, with the code in the fragment. */
  launchUrl?: string
  port: number
  /** The number of API calls that run now. */
  busy: () => number
  /** Stops new connections, and resolves when the running calls end. */
  close: () => Promise<void>
}

const MAX_BODY_BYTES = 64 * 1024

const NDJSON = 'application/x-ndjson'

// The server sends no CORS headers, so a page of another origin cannot read
// a response. The web runtime writes its styles into <style> elements at
// run time and supports no nonce, so the page needs 'unsafe-inline' for
// styles. Scripts stay 'self'.
const SECURITY_HEADERS: OutgoingHttpHeaders = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}

/** Starts the `devhub ui` server on 127.0.0.1, never on another address. */
export async function startUiServer(
  options: UiServerOptions,
): Promise<UiServer> {
  let port = options.port
  let busy = 0
  const launch: LaunchCode | undefined =
    options.launchCode === undefined
      ? undefined
      : {
          code: options.launchCode,
          expiresAt: options.context.now().getTime() + LAUNCH_CODE_LIFETIME_MS,
          used: false,
        }
  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      const message = unexpected(error)
      options.context.io.err(message)
      if (!response.headersSent) {
        sendJson(response, apiError(500, message))
      } else {
        response.destroy()
      }
    })
  })

  async function handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const method = request.method ?? 'GET'
    const { pathname } = new URL(request.url ?? '/', serverOrigin(port))
    const api = pathname === '/api' || pathname.startsWith('/api/')
    const refused = refusal(
      {
        method,
        api,
        launch: pathname === LAUNCH_ROUTE,
        headers: request.headers,
      },
      { port, token: options.token },
    )
    if (refused !== undefined) {
      request.resume()
      if (api) {
        sendJson(response, apiError(refused.status, refused.message))
      } else {
        sendText(response, refused.status, refused.message)
      }
      return
    }
    if (!api) {
      request.resume()
      await sendPageFile(response, method, options.files, pathname)
      return
    }

    if (pathname === LAUNCH_ROUTE) {
      await giveToken(request, response, method)
      return
    }

    const route = Object.hasOwn(API_ROUTES, pathname)
      ? API_ROUTES[pathname]
      : undefined
    if (route === undefined) {
      request.resume()
      sendJson(response, apiError(404, `DevHub has no API ${pathname}.`))
      return
    }
    if (method !== route.method) {
      request.resume()
      sendJson(
        response,
        apiError(405, `Use ${route.method} for ${pathname}.`),
        { Allow: route.method },
      )
      return
    }
    busy++
    try {
      const body = method === 'POST' ? await readJsonBody(request) : undefined
      const { context } = options
      if (body?.error !== undefined) {
        sendJson(response, body.error)
      } else if (route.stream && accepts(request.headers.accept, NDJSON)) {
        await sendStream(response, context, (progress) =>
          route.handle(body?.value, context, progress),
        )
      } else {
        sendJson(
          response,
          await route.handle(body?.value, context, (text) =>
            context.io.err(text),
          ),
        )
      }
    } finally {
      busy--
    }
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, LOOPBACK, () => {
      server.off('error', reject)
      resolve()
    })
  })
  port = (server.address() as AddressInfo).port

  /** Gives the token for the launch code, one time. */
  async function giveToken(
    request: IncomingMessage,
    response: ServerResponse,
    method: string,
  ): Promise<void> {
    if (method !== 'POST') {
      request.resume()
      sendJson(response, apiError(405, `Use POST for ${LAUNCH_ROUTE}.`), {
        Allow: 'POST',
      })
      return
    }
    const body = await readJsonBody(request)
    if (body.error !== undefined) {
      sendJson(response, body.error)
      return
    }
    const code = isRecord(body.value) ? body.value.code : undefined
    const refused = launchRefusal(launch, code, options.context.now().getTime())
    if (refused !== undefined || launch === undefined) {
      sendJson(response, apiError(403, refused ?? ''))
      return
    }
    launch.used = true
    sendJson(response, { status: 200, body: { token: options.token } })
  }

  return {
    url: `${serverOrigin(port)}/#token=${options.token}`,
    ...(launch === undefined
      ? {}
      : { launchUrl: `${serverOrigin(port)}/#launch=${launch.code}` }),
    port,
    busy: () => busy,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
      }),
  }
}

type BodyResult = { value?: unknown; error?: ApiResponse }

async function readJsonBody(request: IncomingMessage): Promise<BodyResult> {
  const chunks: Buffer[] = []
  let size = 0
  // Read to the end, so the response can still go out on this connection.
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size <= MAX_BODY_BYTES) {
      chunks.push(chunk)
    }
  }
  if (size > MAX_BODY_BYTES) {
    return {
      error: apiError(
        413,
        `The request body is larger than ${MAX_BODY_BYTES} bytes.`,
      ),
    }
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') {
    return {}
  }
  try {
    return { value: JSON.parse(text) }
  } catch {
    return { error: apiError(400, 'The request body is not valid JSON.') }
  }
}

async function sendPageFile(
  response: ServerResponse,
  method: string,
  root: string,
  pathname: string,
): Promise<void> {
  if (method !== 'GET' && method !== 'HEAD') {
    sendText(response, 405, 'Use GET for a file of the page.', {
      Allow: 'GET, HEAD',
    })
    return
  }
  const file = pageFile(root, pathname)
  const info =
    file === undefined ? undefined : await stat(file).catch(() => undefined)
  if (file === undefined || info === undefined || !info.isFile()) {
    sendText(response, 404, 'DevHub has no such file.')
    return
  }
  response.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType(file),
    'Content-Length': info.size,
    'Cache-Control': 'no-cache',
  })
  if (method === 'HEAD') {
    response.end()
    return
  }
  createReadStream(file)
    .on('error', () => response.destroy())
    .pipe(response)
}

function sendJson(
  response: ServerResponse,
  { status, body }: ApiResponse,
  headers: OutgoingHttpHeaders = {},
): void {
  const text = JSON.stringify(body)
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    ...headers,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
  })
  response.end(text)
}

/**
 * Sends each progress line when it comes, and the result in the last line.
 * The head goes out before the first line, so the status of the result is in
 * the last line, not in the head. The server log gets each line too.
 */
async function sendStream(
  response: ServerResponse,
  context: CliContext,
  handle: (progress: (text: string) => void) => Promise<ApiResponse>,
): Promise<void> {
  response.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': `${NDJSON}; charset=utf-8`,
    'Cache-Control': 'no-store',
  })
  response.flushHeaders()
  // The page can close the connection. The work then runs to its end, the
  // same as when nobody reads the answer.
  const send = (line: ApiStreamLine) => {
    if (!response.destroyed) {
      response.write(`${JSON.stringify(line)}\n`)
    }
  }
  let result: ApiResponse
  try {
    result = await handle((text) => {
      context.io.err(text)
      send({ type: 'progress', text })
    })
  } catch (error) {
    const message = unexpected(error)
    context.io.err(message)
    result = apiError(500, message)
  }
  send({ type: 'result', status: result.status, body: result.body })
  response.end()
}

function accepts(accept: string | undefined, type: string): boolean {
  return (accept ?? '')
    .split(',')
    .some((entry) => entry.split(';')[0]?.trim().toLowerCase() === type)
}

function sendText(
  response: ServerResponse,
  status: number,
  text: string,
  headers: OutgoingHttpHeaders = {},
): void {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    ...headers,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
  })
  response.end(text)
}
