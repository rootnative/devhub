/**
 * The result of a flow that the CLI and the `devhub ui` server share. A flow
 * writes nothing to stdout or stderr. The CLI prints the message of an
 * error, and the server sends it as `{ "error": message }`.
 */
export type FlowResult<T> = { kind: 'ok'; value: T } | FlowError

/**
 * `usage`: the fix is an option of the command, so the CLI exit code is 2.
 * `busy`: another sync holds the store lock, so the CLI exit code is 3.
 */
export type FlowError = {
  kind: 'error'
  message: string
  usage: boolean
  busy?: boolean
}

export function failure(message: string): FlowError {
  return { kind: 'error', message, usage: false }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function unexpected(error: unknown): string {
  return `DevHub hit an error that it did not expect: ${errorMessage(error)}`
}

/** The end of a message about an error that DevHub does not expect. */
export const REPORT_IT =
  'If the message does not give the fix, report it at https://github.com/rootnative/devhub/issues.'
