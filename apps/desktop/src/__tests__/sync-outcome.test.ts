import { describe, expect, it } from 'vitest'
import { readSyncOutcome } from '../sync-outcome'

const REPORT = {
  dryRun: false,
  projects: [
    {
      project: '/Users/ana/my-app',
      status: 'ok',
      builds: [{ id: 'aaaa1111', status: 'downloaded' }],
    },
  ],
}

describe('readSyncOutcome', () => {
  it('reads the report of a sync that ran', () => {
    expect(readSyncOutcome(0, JSON.stringify(REPORT), '')).toEqual({
      kind: 'ran',
      report: REPORT,
    })
  })

  it('reads the report when a project failed, with exit code 1', () => {
    expect(
      readSyncOutcome(1, JSON.stringify(REPORT), 'my-app: reading …'),
    ).toEqual({ kind: 'ran', report: REPORT })
  })

  it('is busy with exit code 3', () => {
    expect(
      readSyncOutcome(3, '', 'Another devhub sync runs now (process 7).'),
    ).toEqual({ kind: 'busy' })
  })

  it('gives the message of stderr when the sync did not run', () => {
    expect(
      readSyncOutcome(1, '', 'eas-cli has no login. Run "eas login".\n'),
    ).toEqual({
      kind: 'failed',
      message: 'eas-cli has no login. Run "eas login".',
    })
  })

  it('names the exit code when stderr is empty, or stdout is not a report', () => {
    expect(readSyncOutcome(9, '', '')).toEqual({
      kind: 'failed',
      message: 'devhub sync exited with code 9.',
    })
    expect(readSyncOutcome(0, '{"other":1}', '')).toEqual({
      kind: 'failed',
      message: 'devhub sync exited with code 0.',
    })
  })
})
