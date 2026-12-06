import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * The settings of the app, in the `userData` folder of Electron. They are
 * not in the DevHub store, so the CLI and the browser page never see them.
 * The login item has no copy here: the OS keeps it.
 */
export type AppSettings = {
  /** Sync each project once a day in the background. Off by default. */
  dailySync: boolean
  /** The time of the last background sync that ran, as an ISO string. */
  lastSyncAt?: string
}

export const DEFAULT_SETTINGS: AppSettings = { dailySync: false }

const SCHEMA_VERSION = 1

export function settingsFile(userData: string): string {
  return path.join(userData, 'settings.json')
}

/** A value that is not valid gives its default, and the others stay. */
export function parseSettings(text: string): AppSettings {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return DEFAULT_SETTINGS
  }
  if (typeof value !== 'object' || value === null) {
    return DEFAULT_SETTINGS
  }
  const settings: AppSettings = {
    dailySync:
      'dailySync' in value && typeof value.dailySync === 'boolean'
        ? value.dailySync
        : DEFAULT_SETTINGS.dailySync,
  }
  if (
    'lastSyncAt' in value &&
    typeof value.lastSyncAt === 'string' &&
    !Number.isNaN(Date.parse(value.lastSyncAt))
  ) {
    settings.lastSyncAt = value.lastSyncAt
  }
  return settings
}

export async function readSettings(file: string): Promise<AppSettings> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return DEFAULT_SETTINGS
  }
  return parseSettings(text)
}

/** Writes a temporary file first, so a crash never leaves half a file. */
export async function writeSettings(
  file: string,
  settings: AppSettings,
): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  const text = `${JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...settings }, null, 2)}\n`
  await writeFile(temp, text, 'utf8')
  await rename(temp, file)
}
