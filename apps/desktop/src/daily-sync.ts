export const DAY_MS = 24 * 60 * 60 * 1000

/**
 * A check each hour, not one timer of 24 hours. A timer does not run while
 * the computer sleeps, so a long timer can lose a day.
 */
export const CHECK_MS = 60 * 60 * 1000

/** `true` when no background sync ran yet, or the last one is a day old. */
export function syncDue(lastSyncAt: string | undefined, now: Date): boolean {
  if (lastSyncAt === undefined) {
    return true
  }
  return now.getTime() - Date.parse(lastSyncAt) >= DAY_MS
}

export type DailySyncDeps = {
  now: () => Date
  enabled: () => boolean
  lastSyncAt: () => string | undefined
  /** Runs one background sync, and records its time when it ran. */
  sync: () => Promise<void>
}

export type DailySync = {
  /** Runs the sync now when it is on and due. */
  check: () => Promise<void>
  stop: () => void
}

/** Checks at once, and then each hour. Only one sync runs at a time. */
export function startDailySync(deps: DailySyncDeps): DailySync {
  let running = false
  const check = async () => {
    if (running || !deps.enabled() || !syncDue(deps.lastSyncAt(), deps.now())) {
      return
    }
    running = true
    try {
      await deps.sync()
    } finally {
      running = false
    }
  }
  const timer = setInterval(() => void check(), CHECK_MS)
  void check()
  return { check, stop: () => clearInterval(timer) }
}
