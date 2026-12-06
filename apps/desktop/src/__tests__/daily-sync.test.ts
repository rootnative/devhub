import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHECK_MS, DAY_MS, startDailySync, syncDue } from '../daily-sync'

const NOW = new Date('2026-12-07T09:00:00.000Z')
const HOUR = 60 * 60 * 1000

function ago(ms: number): string {
  return new Date(Date.now() - ms).toISOString()
}

describe('syncDue', () => {
  it('is true when no background sync ran yet', () => {
    expect(syncDue(undefined, NOW)).toBe(true)
  })

  it('is true after one day, and false before', () => {
    const last = NOW.getTime()
    expect(syncDue(new Date(last).toISOString(), new Date(last + DAY_MS))).toBe(
      true,
    )
    expect(
      syncDue(new Date(last).toISOString(), new Date(last + DAY_MS - 1)),
    ).toBe(false)
  })
})

describe('startDailySync', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  /** A fake app: each sync records its time, as the app does. */
  function fakeApp(options: { enabled: boolean; lastSyncAt?: string }) {
    let lastSyncAt = options.lastSyncAt
    const runs: string[] = []
    const daily = startDailySync({
      now: () => new Date(),
      enabled: () => options.enabled,
      lastSyncAt: () => lastSyncAt,
      sync: async () => {
        lastSyncAt = new Date().toISOString()
        runs.push(lastSyncAt)
      },
    })
    return { daily, runs }
  }

  it('syncs at once when it is on and no sync ran yet', async () => {
    const { daily, runs } = fakeApp({ enabled: true })
    await vi.advanceTimersByTimeAsync(0)

    expect(runs).toEqual([NOW.toISOString()])
    daily.stop()
  })

  it('syncs at the first hourly check after one day', async () => {
    const { daily, runs } = fakeApp({
      enabled: true,
      lastSyncAt: ago(DAY_MS - 30 * 60 * 1000),
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(runs).toEqual([])

    await vi.advanceTimersByTimeAsync(CHECK_MS)
    expect(runs).toEqual([new Date(NOW.getTime() + HOUR).toISOString()])

    await vi.advanceTimersByTimeAsync(23 * HOUR)
    expect(runs).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(runs).toHaveLength(2)
    daily.stop()
  })

  it('never syncs while it is off', async () => {
    const { daily, runs } = fakeApp({ enabled: false })
    await vi.advanceTimersByTimeAsync(3 * DAY_MS)

    expect(runs).toEqual([])
    daily.stop()
  })

  it('starts no second sync while one runs', async () => {
    let finish = () => {}
    const sync = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const daily = startDailySync({
      now: () => new Date(),
      enabled: () => true,
      lastSyncAt: () => undefined,
      sync,
    })
    await vi.advanceTimersByTimeAsync(3 * CHECK_MS)
    await daily.check()

    expect(sync).toHaveBeenCalledTimes(1)
    finish()
    daily.stop()
  })

  it('checks no more after stop', async () => {
    const { daily, runs } = fakeApp({ enabled: true, lastSyncAt: ago(0) })
    daily.stop()
    await vi.advanceTimersByTimeAsync(2 * DAY_MS)

    expect(runs).toEqual([])
  })
})
