import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  parseSettings,
  readSettings,
  settingsFile,
  writeSettings,
} from '../settings'

describe('parseSettings', () => {
  it('reads the settings', () => {
    expect(
      parseSettings(
        '{"schemaVersion":1,"dailySync":true,"lastSyncAt":"2026-12-07T09:00:00.000Z"}',
      ),
    ).toEqual({ dailySync: true, lastSyncAt: '2026-12-07T09:00:00.000Z' })
  })

  it('gives the defaults for a file that is not JSON or not an object', () => {
    expect(parseSettings('{')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('[1]')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS)
  })

  it('gives the default for each value that is not valid, and keeps the others', () => {
    expect(
      parseSettings('{"dailySync":"yes","lastSyncAt":"2026-12-07"}'),
    ).toEqual({ dailySync: false, lastSyncAt: '2026-12-07' })
    expect(parseSettings('{"dailySync":true,"lastSyncAt":"soon"}')).toEqual({
      dailySync: true,
    })
  })
})

describe('readSettings and writeSettings', () => {
  const folders: string[] = []

  afterEach(async () => {
    await Promise.all(
      folders.splice(0).map((folder) => rm(folder, { recursive: true })),
    )
  })

  async function tempFolder(): Promise<string> {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'devhub-settings-'))
    folders.push(folder)
    return folder
  }

  it('gives the defaults when the file does not exist', async () => {
    const file = settingsFile(await tempFolder())

    expect(await readSettings(file)).toEqual(DEFAULT_SETTINGS)
  })

  it('writes the settings with the schema version, and reads them back', async () => {
    const folder = await tempFolder()
    const file = settingsFile(path.join(folder, 'new'))
    const settings = {
      dailySync: true,
      lastSyncAt: '2026-12-07T09:00:00.000Z',
    }

    await writeSettings(file, settings)

    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
      schemaVersion: 1,
      ...settings,
    })
    expect(await readSettings(file)).toEqual(settings)
    expect(await readdir(path.dirname(file))).toEqual(['settings.json'])
  })

  it('replaces a file that is not valid', async () => {
    const file = settingsFile(await tempFolder())
    await writeFile(file, 'not json')

    await writeSettings(file, { dailySync: true })

    expect(await readSettings(file)).toEqual({ dailySync: true })
  })
})
