import { describe, expect, it } from 'vitest'
import { QUIT_NOW_BUTTON, quitStep, waitDialog } from '../quit'

describe('quitStep', () => {
  it('quits when no child runs', () => {
    expect(quitStep({ childRunning: false, stopping: false })).toBe('quit')
    expect(quitStep({ childRunning: false, stopping: true })).toBe('quit')
  })

  it('stops the child at the first request, and at once at the next one', () => {
    expect(quitStep({ childRunning: true, stopping: false })).toBe('stop')
    expect(quitStep({ childRunning: true, stopping: true })).toBe('stop-now')
  })
})

describe('waitDialog', () => {
  it('waits by default, and Escape waits too', () => {
    const options = waitDialog()

    expect(options.buttons[options.defaultId]).toBe('Wait')
    expect(options.buttons[options.cancelId]).toBe('Wait')
    expect(options.buttons[QUIT_NOW_BUTTON]).toBe('Quit Now')
  })
})
