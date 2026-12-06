import path from 'node:path'
import type { SyncOutcome, SyncReport } from './sync-outcome'

/** A desktop notification. The OS shows the name of the app above it. */
export type Notice = { title: string; body: string }

/**
 * The notification after a background sync: new builds, or a failure. A
 * sync that the user started with Sync Now also says when it found nothing
 * new, or did not run because another sync runs.
 */
export function syncNotice(
  outcome: SyncOutcome,
  manual: boolean,
): Notice | undefined {
  switch (outcome.kind) {
    case 'busy':
      return manual
        ? {
            title: 'Another sync runs now',
            body: 'Choose Sync Now again when it ends.',
          }
        : undefined
    case 'failed':
      return { title: 'The sync failed', body: outcome.message }
    case 'ran':
      return reportNotice(outcome.report, manual)
  }
}

function reportNotice(report: SyncReport, manual: boolean): Notice | undefined {
  const downloaded = report.projects.flatMap((project) =>
    project.builds
      .filter((build) => build.status === 'downloaded')
      .map(() => path.basename(project.project)),
  )
  const failures = report.projects.flatMap((project) => {
    const line = failureLine(project)
    return line === undefined ? [] : [line]
  })
  if (failures.length > 0) {
    const also =
      downloaded.length > 0
        ? ` DevHub downloaded ${builds(downloaded.length)}.`
        : ''
    return {
      title:
        failures.length === 1
          ? 'The sync failed for 1 project'
          : `The sync failed for ${failures.length} projects`,
      body: `${failures[0]}${also}`,
    }
  }
  if (downloaded.length > 0) {
    return {
      title: builds(downloaded.length),
      body: `From ${list([...new Set(downloaded)])}.`,
    }
  }
  return manual
    ? { title: 'No new builds', body: 'The store has each EAS build.' }
    : undefined
}

function failureLine(
  project: SyncReport['projects'][number],
): string | undefined {
  const name = path.basename(project.project)
  if (project.status === 'failed') {
    return `${name}: ${project.error ?? 'The sync failed.'}`
  }
  const build = project.builds.find(
    (candidate) => candidate.status === 'failed',
  )
  if (build !== undefined) {
    return `${name}: ${build.error ?? 'A download failed.'}`
  }
  return undefined
}

function builds(count: number): string {
  return `${count} new ${count === 1 ? 'build' : 'builds'}`
}

function list(names: readonly string[]): string {
  if (names.length <= 2) {
    return names.join(' and ')
  }
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`
}
