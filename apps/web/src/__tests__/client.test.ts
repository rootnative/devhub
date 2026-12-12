import { describe, expect, it } from 'vitest'
import {
  getJson,
  noAnswer,
  noToken,
  postJson,
  postLaunch,
  postStream,
  readLines,
  tokenRefused,
  type Fetcher,
  type StreamFetcher,
} from '../api/client'

function answer(status: number, body: unknown): Fetcher {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === undefined) {
        throw new SyntaxError('Unexpected end of JSON input')
      }
      return body
    },
  })
}

describe('the messages without an answer', () => {
  it('tell the user of the browser to open the printed URL', () => {
    expect(noToken('browser')).toBe(
      'This page has no token. Open the URL that devhub ui printed in the terminal.',
    )
    expect(tokenRefused('browser')).toBe(
      'DevHub did not accept the token of this page. Each run of devhub ui makes a new token. Open the URL that devhub ui printed in the terminal.',
    )
    expect(noAnswer('browser')).toBe(
      'DevHub does not answer. Run devhub ui again, and open the URL that it prints.',
    )
  })

  it('tell the user of the desktop app to open the app again', () => {
    expect(noToken('desktop')).toBe(
      'This page has no token. Quit DevHub, and then open it again.',
    )
    expect(tokenRefused('desktop')).toBe(
      'DevHub did not accept the token of this page. Quit DevHub, and then open it again.',
    )
    expect(noAnswer('desktop')).toBe(
      'DevHub does not answer. Quit DevHub, and then open it again.',
    )
  })
})

describe('postLaunch', () => {
  it('sends the launch code with no token, and returns the token', async () => {
    const calls: unknown[] = []
    const fetcher: Fetcher = async (input, init) => {
      calls.push([input, init])
      return answer(200, { token: 'abc' })(input, init)
    }

    expect(await postLaunch('code', 'browser', fetcher)).toEqual({
      kind: 'ok',
      value: { token: 'abc' },
    })
    expect(calls).toEqual([
      [
        '/api/launch',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"code":"code"}',
        },
      ],
    ])
  })

  it('gives the message of a refusal', async () => {
    expect(
      await postLaunch(
        'code',
        'browser',
        answer(403, { error: 'This link opened DevHub one time already.' }),
      ),
    ).toEqual({
      kind: 'error',
      message: 'This link opened DevHub one time already.',
    })
  })
})

describe('getJson', () => {
  it('sends the token, and returns the JSON', async () => {
    const calls: unknown[] = []
    const fetcher: Fetcher = async (input, init) => {
      calls.push([input, init])
      return answer(200, { builds: [] })(input, init)
    }

    expect(await getJson('/api/builds', 'abc', 'browser', fetcher)).toEqual({
      kind: 'ok',
      value: { builds: [] },
    })
    expect(calls).toEqual([
      ['/api/builds', { headers: { Authorization: 'Bearer abc' } }],
    ])
  })

  it.each(['browser', 'desktop'] as const)(
    'gives the token message of the %s for a 401',
    async (host) => {
      expect(
        await getJson('/api/builds', 'old', host, answer(401, { error: 'x' })),
      ).toEqual({ kind: 'error', message: tokenRefused(host) })
    },
  )

  it('shows the message of the CLI for a failure', async () => {
    expect(
      await getJson(
        '/api/builds',
        'abc',
        'browser',
        answer(422, { error: 'DevHub cannot read projects.json.' }),
      ),
    ).toEqual({ kind: 'error', message: 'DevHub cannot read projects.json.' })
  })

  it('gives the status when the body has no message', async () => {
    expect(
      await getJson('/api/builds', 'abc', 'browser', answer(502, undefined)),
    ).toEqual({ kind: 'error', message: 'DevHub answered with HTTP 502.' })
  })

  it.each(['browser', 'desktop'] as const)(
    'gives the no-answer message of the %s when the request fails',
    async (host) => {
      const down: Fetcher = async () => {
        throw new TypeError('Failed to fetch')
      }

      expect(await getJson('/api/builds', 'abc', host, down)).toEqual({
        kind: 'error',
        message: noAnswer(host),
      })
    },
  )
})

describe('postJson', () => {
  it('sends the token and the body as JSON', async () => {
    const calls: unknown[] = []
    const fetcher: Fetcher = async (input, init) => {
      calls.push([input, init])
      return answer(200, { id: 'a' })(input, init)
    }

    expect(
      await postJson(
        '/api/install',
        'abc',
        'browser',
        { id: 'a', device: 'd' },
        fetcher,
      ),
    ).toEqual({ kind: 'ok', value: { id: 'a' } })
    expect(calls).toEqual([
      [
        '/api/install',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer abc',
            'Content-Type': 'application/json',
          },
          body: '{"id":"a","device":"d"}',
        },
      ],
    ])
  })

  it('shows the message of the CLI when the install fails', async () => {
    const message =
      '"adb install" failed with INSTALL_FAILED_UPDATE_INCOMPATIBLE.'

    expect(
      await postJson(
        '/api/install',
        'abc',
        'browser',
        { id: 'a', device: 'd' },
        answer(422, { error: message }),
      ),
    ).toEqual({ kind: 'error', message })
  })
})

function byteStream(
  chunks: Uint8Array<ArrayBuffer>[],
): ReadableStream<Uint8Array<ArrayBuffer>> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk)
      }
      controller.close()
    },
  })
}

function textStream(chunks: string[]): ReadableStream<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder()
  return byteStream(chunks.map((chunk) => encoder.encode(chunk)))
}

function streamed(chunks: string[]): StreamFetcher {
  return async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError('Unexpected token')
    },
    body: textStream(chunks),
  })
}

const RESULT = '{"type":"result","status":200,"body":{"projects":[]}}\n'

describe('postStream', () => {
  it('asks for NDJSON, gives each progress line, and returns the result', async () => {
    const calls: unknown[] = []
    const progress: string[] = []
    const fetcher: StreamFetcher = async (input, init) => {
      calls.push([input, init])
      return streamed([
        '{"type":"progress","text":"app: rea',
        'ding."}\n{"type":"progress","text":"app: downloading build 1 of 1, Android aaaa1111."}\n',
        RESULT,
      ])(input, init)
    }

    expect(
      await postStream(
        '/api/sync',
        'abc',
        'browser',
        {},
        (text) => progress.push(text),
        fetcher,
      ),
    ).toEqual({ kind: 'ok', value: { projects: [] } })
    expect(progress).toEqual([
      'app: reading.',
      'app: downloading build 1 of 1, Android aaaa1111.',
    ])
    expect(calls).toEqual([
      [
        '/api/sync',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer abc',
            'Content-Type': 'application/json',
            Accept: 'application/x-ndjson',
          },
          body: '{}',
        },
      ],
    ])
  })

  it('gives the message of the result line for a failed status', async () => {
    const message = 'Another devhub sync runs now (process 7).'

    expect(
      await postStream(
        '/api/sync',
        'abc',
        'browser',
        {},
        () => {},
        streamed([
          `{"type":"result","status":422,"body":{"error":"${message}"}}`,
        ]),
      ),
    ).toEqual({ kind: 'error', message })
  })

  it('gives the plain JSON message of a refusal before the route', async () => {
    expect(
      await postStream(
        '/api/sync',
        'old',
        'desktop',
        {},
        () => {},
        async () => ({
          ok: false,
          status: 401,
          json: async () => ({ error: 'x' }),
          body: null,
        }),
      ),
    ).toEqual({ kind: 'error', message: tokenRefused('desktop') })
  })

  it.each(['browser', 'desktop'] as const)(
    'gives the no-answer message of the %s when the stream ends with no result line',
    async (host) => {
      expect(
        await postStream(
          '/api/sync',
          'abc',
          host,
          {},
          () => {},
          streamed(['{"type":"progress","text":"app: reading."}\n']),
        ),
      ).toEqual({ kind: 'error', message: noAnswer(host) })
    },
  )

  it('gives the no-answer message when the request fails', async () => {
    expect(
      await postStream(
        '/api/sync',
        'abc',
        'browser',
        {},
        () => {},
        async () => {
          throw new TypeError('Failed to fetch')
        },
      ),
    ).toEqual({ kind: 'error', message: noAnswer('browser') })
  })

  it('skips a line of a type that the page does not know', async () => {
    const progress: string[] = []

    expect(
      await postStream(
        '/api/sync',
        'abc',
        'browser',
        {},
        (text) => progress.push(text),
        streamed(['{"type":"later","text":"x"}\n', RESULT]),
      ),
    ).toEqual({ kind: 'ok', value: { projects: [] } })
    expect(progress).toEqual([])
  })
})

describe('readLines', () => {
  it('joins a character that two chunks split, and keeps a last line with no line end', async () => {
    const bytes = new TextEncoder().encode('caf\u00e9: one\ntwo')
    const cut = 4
    const lines: string[] = []

    await readLines(
      byteStream([bytes.slice(0, cut), bytes.slice(cut)]),
      (line) => lines.push(line),
    )

    expect(lines).toEqual(['caf\u00e9: one', 'two'])
  })
})
