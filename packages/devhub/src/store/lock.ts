import { randomUUID } from 'node:crypto'
import {
  constants,
  copyFile,
  link,
  mkdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { isErrnoException, tempPath } from './files'

export class StoreLockedError extends Error {
  constructor(
    readonly pid: number,
    readonly file: string,
  ) {
    super(
      `Another devhub sync runs now (process ${pid}). Wait for it to finish, and then start the sync again. If no devhub sync runs, delete ${file}.`,
    )
    this.name = 'StoreLockedError'
  }
}

export type StoreLock = { release: () => Promise<void> }

/** The lock of a sync. A lock of an earlier DevHub has the `pid` only. */
type LockInfo = { pid: number; bootTime?: number }

/** Many syncs that start at the same time can each see a lock go. */
const MAX_ATTEMPTS = 10

/**
 * The difference between two calculations of the boot time that is still
 * the same start of the computer. A change of the system clock moves the
 * calculation.
 */
const BOOT_TIME_TOLERANCE_S = 300

/** A copied lock can be incomplete for a short time. See `createLock`. */
const INCOMPLETE_READS = 10
const INCOMPLETE_READ_DELAY_MS = 50

/** A delete of a lock takes a few milliseconds. See `removeLock`. */
const GUARD_WAITS = 200
const GUARD_WAIT_MS = 10

/**
 * Takes the sync lock of the store. A sync replaces each incomplete build
 * folder, so a second sync at the same time can delete a download that the
 * first sync still writes.
 *
 * The lock is stale when its process no longer runs, or when it is from an
 * earlier start of the computer: then its process ID can belong to a
 * different program. This function takes a stale lock.
 */
export async function acquireSyncLock(home: string): Promise<StoreLock> {
  await mkdir(home, { recursive: true })
  const file = path.join(home, 'sync.lock')
  const text = lockText()
  const temp = tempPath(file)
  await writeFile(temp, text, { flag: 'wx' })
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (await createLock(temp, file)) {
        return { release: () => removeLock(file, text) }
      }
      const held = await readLock(file)
      if (held === undefined) {
        continue
      }
      if (held.lock !== undefined && isHeld(held.lock)) {
        throw new StoreLockedError(held.lock.pid, file)
      }
      await removeLock(file, held.text)
    }
  } finally {
    await rm(temp, { force: true })
  }
  throw new Error(
    `DevHub cannot take the sync lock at ${file}. Delete the file if no devhub sync runs, and then start the sync again.`,
  )
}

/**
 * Gives `source` the name `file`, only when `file` does not exist. A hard
 * link shows the complete file in one step, so a reader never sees a lock
 * with no process ID. A file system with no hard links, for example FAT,
 * gets a copy, which can show an incomplete file for a short time.
 */
async function createLock(source: string, file: string): Promise<boolean> {
  try {
    await link(source, file)
    return true
  } catch (error) {
    if (isCode(error, 'EEXIST')) {
      return false
    }
  }
  try {
    await copyFile(source, file, constants.COPYFILE_EXCL)
    return true
  } catch (error) {
    if (isCode(error, 'EEXIST')) {
      return false
    }
    throw error
  }
}

/** `undefined` when no lock exists now. */
async function readLock(
  file: string,
): Promise<{ text: string; lock: LockInfo | undefined } | undefined> {
  for (let read = 1; ; read++) {
    const text = await readText(file)
    if (text === undefined) {
      return undefined
    }
    const lock = parseLock(text)
    if (lock !== undefined || read >= INCOMPLETE_READS) {
      return { text, lock }
    }
    await delay(INCOMPLETE_READ_DELAY_MS)
  }
}

/**
 * Reads `<pid>\n<boot time>\n<token>\n`, or `<pid>\n` from an earlier
 * DevHub. Other text is an incomplete or a damaged lock.
 */
export function parseLock(text: string): LockInfo | undefined {
  if (!text.endsWith('\n')) {
    return undefined
  }
  const lines = text.slice(0, -1).split('\n')
  const pid = positiveInteger(lines[0])
  if (pid === undefined) {
    return undefined
  }
  if (lines.length === 1) {
    return { pid }
  }
  const boot = positiveInteger(lines[1])
  if (lines.length !== 3 || boot === undefined || !lines[2]) {
    return undefined
  }
  return { pid, bootTime: boot }
}

function positiveInteger(text: string | undefined): number | undefined {
  if (text === undefined || !/^\d+$/.test(text)) {
    return undefined
  }
  const value = Number(text)
  return Number.isSafeInteger(value) && value > 0 ? value : undefined
}

/**
 * Deletes the lock only when it still holds `expected`. Only one process at
 * a time deletes a lock: it holds the guard `<file>.remove` while it reads
 * the lock and deletes it. So a new lock cannot take the place between the
 * read and the delete, because only a delete makes the place free.
 */
export async function removeLock(
  file: string,
  expected: string,
): Promise<void> {
  const guard = `${file}.remove`
  const temp = tempPath(guard)
  await writeFile(temp, lockText(), { flag: 'wx' })
  try {
    for (let wait = 0; wait < GUARD_WAITS; wait++) {
      if (await createLock(temp, guard)) {
        try {
          if ((await readText(file)) === expected) {
            await rm(file, { force: true })
          }
          return
        } finally {
          await rm(guard, { force: true })
        }
      }
      const held = await readLock(guard)
      if (held?.lock !== undefined && isHeld(held.lock)) {
        await delay(GUARD_WAIT_MS)
      } else if (held !== undefined) {
        // A process stopped while it held the guard.
        await rm(guard, { force: true })
      }
    }
  } finally {
    await rm(temp, { force: true })
  }
  throw new Error(
    `DevHub cannot delete the sync lock at ${file}. Delete the file ${guard} if no devhub sync runs, and then start the sync again.`,
  )
}

async function readText(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (isCode(error, 'ENOENT')) {
      return undefined
    }
    throw error
  }
}

/** A new lock of this process: `<pid>\n<boot time>\n<token>\n`. */
function lockText(): string {
  return `${process.pid}\n${bootTime()}\n${randomUUID()}\n`
}

function isHeld(lock: LockInfo): boolean {
  if (
    lock.bootTime !== undefined &&
    Math.abs(lock.bootTime - bootTime()) > BOOT_TIME_TOLERANCE_S
  ) {
    return false
  }
  return isRunning(lock.pid)
}

/** The start of the computer, in seconds since 1970. */
function bootTime(): number {
  return Math.round(Date.now() / 1000 - os.uptime())
}

function isRunning(pid: number): boolean {
  if (pid === process.pid) {
    return true
  }
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM: the process runs, but it belongs to a different user.
    return isErrnoException(error) && error.code === 'EPERM'
  }
}

function isCode(error: unknown, code: string): boolean {
  return isErrnoException(error) && error.code === code
}
