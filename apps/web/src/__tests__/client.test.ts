import { describe, expect, it } from 'vitest'
import {
  getJson,
  noAnswer,
  noToken,
  postJson,
  tokenRefused,
  type Fetcher,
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
