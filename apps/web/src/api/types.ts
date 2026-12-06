/**
 * The JSON of the devhub ui API: the same JSON as the CLI commands with
 * `--json`. Only the fields that the page reads are here.
 */

export type EasBuild = {
  id: string
  platform: string
  isForIosSimulator?: boolean
  buildProfile?: string
  appVersion?: string
  gitCommitHash?: string
  createdAt?: string
  expirationDate?: string
  app?: { slug?: string; name?: string }
  fingerprint?: { hash?: string }
}

/** A build that `npx expo run:*` made, and the cache provider stored. */
export type LocalBuild = {
  platform: string
  fingerprintHash: string
  /** The Android variant or the iOS configuration. */
  variant: string
  /** The project folder. */
  project: string
  slug?: string
  appVersion?: string
  gitCommitHash?: string
}

type ListedFields = {
  id: string
  path: string
  size: number
  storedAt: string
  /** Why `devhub install` refuses the build on this system, with the fix. */
  installProblem?: string
}

/** `devhub list --json`, one build. */
export type ListedBuild =
  | (ListedFields & { source: 'eas'; eas: EasBuild })
  | (ListedFields & { source: 'local'; local: LocalBuild })

/** `devhub list --json`. The builds are by project, and then newest first. */
export type BuildList = {
  /** The absolute path of the store folder. */
  store: string
  builds: ListedBuild[]
  incomplete: string[]
  unreadable: { id: string; reason: string }[]
}

export type Device = {
  platform: 'android' | 'ios'
  kind: 'emulator' | 'physical' | 'simulator'
  id: string
  name: string
  state: string
  ready: boolean
  problem?: string
  osVersion?: string
}

/** `devhub devices --json`. */
export type DeviceReport = {
  devices: Device[]
  warnings: string[]
}

export type BuildStatus =
  | 'downloaded'
  | 'would-download'
  | 'stored'
  | 'expired'
  | 'no-artifact'
  | 'invalid-id'
  | 'failed'

export type BuildOutcome = {
  id: string
  status: BuildStatus
  profile: string
  platform: string
  isForIosSimulator?: boolean
  appVersion?: string
  size?: number
  error?: string
}

export type ProjectSyncResult = {
  /** The project folder. */
  project: string
  status: 'ok' | 'failed' | 'missing'
  profiles: { name: string; platforms: string[] }[]
  builds: BuildOutcome[]
  warnings: string[]
  error?: string
}

/** `devhub sync --all --json`. */
export type SyncReport = {
  dryRun: boolean
  projects: ProjectSyncResult[]
}

/** `devhub install <id> --device <id> --json`. */
export type InstalledBuild = {
  id: string
  path: string
  device: Device
}

/** `devhub doctor --json`. */
export type DoctorReport = {
  checks: DoctorCheck[]
}

export type DoctorStatus = 'ok' | 'warn' | 'fail' | 'skip'

export type DoctorCheck = {
  id: 'node' | 'store' | 'eas' | 'android' | 'ios'
  label: string
  status: DoctorStatus
  detail: string
  fix?: string
}

/** `devhub whoami --json`. */
export type WhoamiReport = {
  state: 'signed-in' | 'signed-out' | 'no-cli' | 'failed'
  cli: 'eas' | 'npx' | 'none'
  user?: string
  message?: string
}

/** One line of the NDJSON answer of `/api/sync`. */
export type ApiStreamLine =
  | { type: 'progress'; text: string }
  | { type: 'result'; status: number; body: unknown }
