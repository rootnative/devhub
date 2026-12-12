import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import spawn from 'cross-spawn'

export type Command = readonly [program: string, ...args: string[]]

export type CommandResult = {
  code: number | null
  stdout: string
  stderr: string
}

export type CommandOptions = {
  cwd: string
  env?: NodeJS.ProcessEnv
  /**
   * `runCommand` stops the program after this time, and rejects with a
   * `CommandTimeoutError`. The default is `TIME_LIMIT.long`.
   */
  timeoutMs?: number
}

export type CommandRunner = (
  command: Command,
  options: CommandOptions,
) => Promise<CommandResult>

/**
 * The time limits of the programs that DevHub runs. A program that stops
 * answering must not hold the store lock, the page, or a build of Expo for
 * ever.
 */
export const TIME_LIMIT = {
  /** A question to a tool, for example `adb devices` or `git rev-parse`. */
  query: 60_000,
  /** eas-cli. With no `eas` on PATH, npx downloads eas-cli first. */
  eas: 5 * 60_000,
  /** An install, an unpack, or a pack of a large build. */
  long: 15 * 60_000,
} as const

/** A program did not end in its time limit, so DevHub stopped it. */
export class CommandTimeoutError extends Error {
  readonly code = 'ETIMEDOUT'

  constructor(
    readonly command: Command,
    readonly timeoutMs: number,
  ) {
    const [program, ...args] = command
    super(
      `"${formatCommand([path.basename(program), ...args])}" did not end in ${formatDuration(timeoutMs)}, so DevHub stopped it. Make sure that the command works in a terminal, and then try again.`,
    )
    this.name = 'CommandTimeoutError'
  }
}

/** The time after a stop request before DevHub kills the program. */
const KILL_DELAY_MS = 2_000

/**
 * Runs a command array with no shell. On Windows, a program such as `eas` is
 * a `.cmd` file, and Node refuses to spawn it without a shell. cross-spawn
 * runs it through `cmd.exe` and escapes each argument, so a space or a quote
 * in an argument cannot change the command.
 *
 * The promise rejects when the program cannot start, for example with the
 * code `ENOENT`, and with a `CommandTimeoutError` after the time limit. A
 * non-zero exit code resolves with `code` set.
 */
export const runCommand: CommandRunner = (command, options) =>
  new Promise((resolve, reject) => {
    const [program, ...args] = command
    const timeoutMs = options.timeoutMs ?? TIME_LIMIT.long
    const child = spawn(program, args, {
      cwd: options.cwd,
      env: childEnv(options.env ?? process.env),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    const timer = setTimeout(() => {
      stopProcessTree(child)
      // A child of the program can keep the pipes open after the program
      // ends, and then `close` never comes. So the promise settles now.
      child.stdout?.destroy()
      child.stderr?.destroy()
      reject(new CommandTimeoutError(command, timeoutMs))
    }, timeoutMs)
    child.stdout?.on('data', (chunk: Buffer) => stdout.push(chunk))
    child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk))
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({
        code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      })
    })
  })

/**
 * The command that stops a process and its children on Windows. cross-spawn
 * starts a `.cmd` file through `cmd.exe`, and a kill of `cmd.exe` does not
 * stop the program that it started.
 */
export function windowsKillTreeCommand(pid: number): Command {
  return ['taskkill', '/pid', String(pid), '/t', '/f']
}

function stopProcessTree(child: ChildProcess): void {
  if (
    child.pid === undefined ||
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return
  }
  if (process.platform === 'win32') {
    const [program, ...args] = windowsKillTreeCommand(child.pid)
    spawn(program, args, { stdio: 'ignore', windowsHide: true }).on(
      'error',
      () => {},
    )
    return
  }
  child.kill('SIGTERM')
  const kill = setTimeout(() => child.kill('SIGKILL'), KILL_DELAY_MS)
  kill.unref()
  child.once('exit', () => clearTimeout(kill))
}

/** For example "60 s" or "5 min". */
function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms} ms`
  }
  return ms >= 120_000 && ms % 60_000 === 0
    ? `${ms / 60_000} min`
    : `${Math.round(ms / 1000)} s`
}

/**
 * For a fix that changes `PATH` or a variable such as `ANDROID_HOME`. A
 * terminal reads the shell profile when it opens, and the desktop app reads
 * it once at its start, so a change reaches neither before a new start.
 */
export const AFTER_PROFILE_CHANGE =
  'After a change to a shell profile, open a new terminal, or quit the DevHub app and open it again.'

/**
 * The environment of a child, without the `npm_config_*` variables. A
 * package manager sets them for a script that it runs, and `pnpm` sets
 * values that npm does not know. npx then writes a warning for each one to
 * stderr, and the warnings hide the real message of eas-cli.
 */
export function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(env)) {
    if (!key.toLowerCase().startsWith('npm_config_')) {
      clean[key] = value
    }
  }
  return clean
}

/**
 * The command as text for a message, with an argument in quotes when it has
 * a space or a special character. DevHub never runs this text.
 */
export function formatCommand(command: Command): string {
  return command
    .map((arg) =>
      /^[\w@%+=:,./-]+$/.test(arg)
        ? arg
        : `"${arg.replace(/(["\\$`])/g, '\\$1')}"`,
    )
    .join(' ')
}

/** The last lines of a command output, on a new line, or an empty string. */
export function outputTail(output: string, count = 5): string {
  const lines = output.trim().split(/\r?\n/).slice(-count).join('\n')
  return lines ? `\n${lines}` : ''
}
