/**
 * What a quit request does now:
 *
 * - `quit`: no `devhub ui` child runs, so the app quits.
 * - `stop`: the first request. The child stops when its sync or install
 *   ends, the same as after Ctrl+C on `devhub ui` in a terminal.
 * - `stop-now`: a request while the child stops. The child stops at once,
 *   the same as after a second Ctrl+C.
 */
export type QuitStep = 'quit' | 'stop' | 'stop-now'

export function quitStep(state: {
  childRunning: boolean
  stopping: boolean
}): QuitStep {
  if (!state.childRunning) {
    return 'quit'
  }
  return state.stopping ? 'stop-now' : 'stop'
}

/**
 * A child with no work stops in a few milliseconds. After this time, the app
 * tells the user why it does not quit.
 */
export const WAIT_NOTICE_DELAY_MS = 1000

export const QUIT_NOW_BUTTON = 1

/** The question while the child waits for a sync or an install. */
export function waitDialog() {
  return {
    type: 'info' as const,
    title: 'DevHub by Root Native',
    message: 'A sync or an install runs now.',
    detail:
      'DevHub quits when it ends. To quit at once, click Quit Now. Then the next sync downloads an incomplete build again.',
    buttons: ['Wait', 'Quit Now'],
    defaultId: 0,
    cancelId: 0,
  }
}
