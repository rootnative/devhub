import { chmod, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CommandTimeoutError,
  TIME_LIMIT,
  childEnv,
  runCommand,
  windowsKillTreeCommand,
} from '../command/run-command'
import { useTempDir } from './helpers'

const ARGS = [
  'build:list',
  'dev client',
  'it\'s "quoted"',
  'a&b|c>d',
  '%PATH%',
  '$HOME',
  '',
]

/**
 * Puts a fake `eas` on PATH that prints its arguments as JSON. On Windows it
 * is a `.cmd` file, the same as the real eas-cli.
 */
async function fakeEasOnPath(dir: string): Promise<NodeJS.ProcessEnv> {
  const script = path.join(dir, 'print-args.cjs')
  await writeFile(
    script,
    'process.stdout.write(JSON.stringify(process.argv.slice(2)))\n',
  )
  if (process.platform === 'win32') {
    await writeFile(
      path.join(dir, 'eas.cmd'),
      `@"${process.execPath}" "%~dp0print-args.cjs" %*\r\n`,
    )
  } else {
    const bin = path.join(dir, 'eas')
    await writeFile(
      bin,
      `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`,
    )
    await chmod(bin, 0o755)
  }
  const pathKey =
    Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ??
    'PATH'
  return {
    ...process.env,
    [pathKey]: `${dir}${path.delimiter}${process.env[pathKey] ?? ''}`,
  }
}

describe('runCommand', () => {
  const tempDir = useTempDir()

  it('passes each argument through unchanged, with no shell', async () => {
    const dir = await tempDir()
    const env = await fakeEasOnPath(dir)

    const result = await runCommand(['eas', ...ARGS], { cwd: dir, env })

    expect(result.stderr).toBe('')
    expect(result.code).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual(ARGS)
  })

  it('resolves with the exit code of a failed program', async () => {
    const dir = await tempDir()

    const result = await runCommand(
      [process.execPath, '-e', 'process.stderr.write("no"); process.exit(3)'],
      { cwd: dir },
    )

    expect(result).toEqual({ code: 3, stdout: '', stderr: 'no' })
  })

  it('rejects with ENOENT when the program does not exist', async () => {
    const dir = await tempDir()

    await expect(
      runCommand(['devhub-no-such-program'], { cwd: dir }),
    ).rejects.toMatchObject({ code: 'ENOENT' })
  })

  // Windows locks the current folder of a running process. At the time
  // limit, runCommand rejects before taskkill ends, so the program can still
  // run when afterEach deletes a temporary folder. The delete then fails
  // with EBUSY. So the two tests below run in a folder that no test deletes.
  const timeoutCwd = os.tmpdir()

  it('stops a program that does not end in its time limit', async () => {
    const started = Date.now()

    const error = await runCommand(
      [process.execPath, '-e', 'setTimeout(() => {}, 30000)'],
      { cwd: timeoutCwd, timeoutMs: 300 },
    ).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(CommandTimeoutError)
    expect(error).toMatchObject({ code: 'ETIMEDOUT', timeoutMs: 300 })
    expect(Date.now() - started).toBeLessThan(5000)
  })

  it('settles at the time limit when a child of the program keeps the pipes open', async () => {
    // The child of the program ends after 4 s, so the test leaves no process.
    const program = [
      "const { spawn } = require('node:child_process')",
      "spawn(process.execPath, ['-e', 'setTimeout(() => {}, 4000)'], { stdio: 'inherit' })",
      'setTimeout(() => {}, 30000)',
    ].join('\n')
    const started = Date.now()

    await expect(
      runCommand([process.execPath, '-e', program], {
        cwd: timeoutCwd,
        timeoutMs: 300,
      }),
    ).rejects.toBeInstanceOf(CommandTimeoutError)
    expect(Date.now() - started).toBeLessThan(3000)
  })
})

describe('CommandTimeoutError', () => {
  it('names the program without its folder, and the time limit', () => {
    expect(
      new CommandTimeoutError(
        ['/sdk/platform-tools/adb', 'devices', '-l'],
        TIME_LIMIT.query,
      ).message,
    ).toBe(
      '"adb devices -l" did not end in 60 s, so DevHub stopped it. Make sure that the command works in a terminal, and then try again.',
    )
    expect(
      new CommandTimeoutError(['eas', 'whoami'], TIME_LIMIT.eas).message,
    ).toContain('"eas whoami" did not end in 5 min,')
  })
})

describe('windowsKillTreeCommand', () => {
  it('stops the process and its children with taskkill', () => {
    expect(windowsKillTreeCommand(4321)).toEqual([
      'taskkill',
      '/pid',
      '4321',
      '/t',
      '/f',
    ])
  })
})

describe('childEnv', () => {
  it('drops the npm_config_* variables of a package manager script', () => {
    expect(
      childEnv({
        PATH: '/usr/bin',
        npm_config_node_linker: 'hoisted',
        NPM_CONFIG_RECURSIVE: 'true',
        npm_lifecycle_event: 'desktop',
      }),
    ).toEqual({ PATH: '/usr/bin', npm_lifecycle_event: 'desktop' })
  })
})
