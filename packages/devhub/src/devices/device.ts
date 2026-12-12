import {
  CommandTimeoutError,
  type Command,
  type CommandResult,
  type CommandRunner,
} from '../command/run-command'
import { isErrnoException } from '../store/files'

export type DevicePlatform = 'android' | 'ios'

/** `physical`: a phone or a tablet that adb sees over USB or Wi-Fi. */
export type DeviceKind = 'emulator' | 'physical' | 'simulator'

export type Device = {
  platform: DevicePlatform
  kind: DeviceKind
  /** The adb serial, or the simulator UDID. */
  id: string
  name: string
  /** The state as the device tool prints it. */
  state: string
  /** DevHub can install a build on the device now. */
  ready: boolean
  /** Why DevHub cannot install on the device now, and the fix. */
  problem?: string
  /** The iOS version of a simulator. */
  osVersion?: string
}

/** A device tool failed, or a build cannot go on a device. */
export class DeviceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DeviceError'
  }
}

/**
 * Runs a device tool. A program that does not start gives `missing`, and a
 * program that does not end in `timeoutMs` gives the timeout message.
 */
export async function runTool(
  run: CommandRunner,
  command: Command,
  cwd: string,
  missing: string,
  timeoutMs: number,
): Promise<CommandResult> {
  try {
    return await run(command, { cwd, timeoutMs })
  } catch (error) {
    if (isErrnoException(error) && error.code === 'ENOENT') {
      throw new DeviceError(missing)
    }
    if (error instanceof CommandTimeoutError) {
      throw new DeviceError(error.message)
    }
    throw error
  }
}
