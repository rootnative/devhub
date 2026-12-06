import { describe, expect, it } from 'vitest'
import { syncNotice } from '../notice'
import type { SyncReport } from '../sync-outcome'

type Project = SyncReport['projects'][number]

function project(
  name: string,
  builds: Project['builds'],
  extra: Partial<Project> = {},
): Project {
  return { project: `/Users/ana/${name}`, status: 'ok', builds, ...extra }
}

function ran(...projects: Project[]) {
  return { kind: 'ran', report: { projects } } as const
}

const NEW = { id: 'aaaa1111', status: 'downloaded' }
const STORED = { id: 'bbbb2222', status: 'stored' }

describe('syncNotice', () => {
  it('counts the new builds, and names their projects', () => {
    expect(syncNotice(ran(project('my-app', [NEW])), false)).toEqual({
      title: '1 new build',
      body: 'From my-app.',
    })
    expect(
      syncNotice(
        ran(
          project('my-app', [NEW, NEW]),
          project('shop', [NEW]),
          project('notes', [STORED]),
          project('chat', [NEW]),
        ),
        false,
      ),
    ).toEqual({ title: '4 new builds', body: 'From my-app, shop, and chat.' })
  })

  it('gives the first failure, and the new builds after it', () => {
    expect(
      syncNotice(
        ran(
          project('my-app', [], {
            status: 'failed',
            error: 'eas.json has no dev client profile.',
          }),
          project('shop', [NEW]),
          project('chat', [
            { id: 'cccc3333', status: 'failed', error: 'HTTP 403.' },
          ]),
        ),
        false,
      ),
    ).toEqual({
      title: 'The sync failed for 2 projects',
      body: 'my-app: eas.json has no dev client profile. DevHub downloaded 1 new build.',
    })
  })

  it('names a failed download', () => {
    expect(
      syncNotice(
        ran(project('chat', [{ id: 'cccc3333', status: 'failed' }])),
        false,
      ),
    ).toEqual({
      title: 'The sync failed for 1 project',
      body: 'chat: A download failed.',
    })
  })

  it('gives the message of a sync that did not run', () => {
    expect(
      syncNotice({ kind: 'failed', message: 'eas-cli has no login.' }, false),
    ).toEqual({ title: 'The sync failed', body: 'eas-cli has no login.' })
  })

  it('says nothing after a daily sync with nothing new, or a busy store', () => {
    expect(syncNotice(ran(project('my-app', [STORED])), false)).toBeUndefined()
    expect(syncNotice({ kind: 'busy' }, false)).toBeUndefined()
  })

  it('answers Sync Now also when it finds nothing new, or another sync runs', () => {
    expect(syncNotice(ran(project('my-app', [STORED])), true)).toEqual({
      title: 'No new builds',
      body: 'The store has each EAS build.',
    })
    expect(syncNotice({ kind: 'busy' }, true)).toEqual({
      title: 'Another sync runs now',
      body: 'Choose Sync Now again when it ends.',
    })
  })
})
