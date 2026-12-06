/** The exit code of `devhub sync` when another sync holds the store lock. */
export const SYNC_BUSY = 3

/**
 * The part of the JSON of `devhub sync --all --json` that the app reads. The
 * app reads the CLI output only, never the store (rule 4).
 */
export type SyncReport = {
  projects: {
    project: string
    status: string
    builds: { id: string; status: string; error?: string }[]
    error?: string
  }[]
}

export type SyncOutcome =
  /** The sync ran. Exit code 1 with a report means that a project failed. */
  | { kind: 'ran'; report: SyncReport }
  /** Another sync holds the lock. Try again at the next check. */
  | { kind: 'busy' }
  /** The sync did not run, for example with no eas-cli login. */
  | { kind: 'failed'; message: string }

export function readSyncOutcome(
  code: number,
  stdout: string,
  stderr: string,
): SyncOutcome {
  if (code === SYNC_BUSY) {
    return { kind: 'busy' }
  }
  const report = code === 0 || code === 1 ? parseReport(stdout) : undefined
  if (report !== undefined) {
    return { kind: 'ran', report }
  }
  const message = stderr.trim()
  return {
    kind: 'failed',
    message: message === '' ? `devhub sync exited with code ${code}.` : message,
  }
}

function parseReport(stdout: string): SyncReport | undefined {
  let value: unknown
  try {
    value = JSON.parse(stdout)
  } catch {
    return undefined
  }
  if (
    typeof value !== 'object' ||
    value === null ||
    !('projects' in value) ||
    !Array.isArray(value.projects)
  ) {
    return undefined
  }
  return value as SyncReport
}
