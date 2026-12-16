# Changelog

All notable changes to `@rootnative/devhub` are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions
follow modified semver: a breaking change bumps the middle digit (`0.1.0`),
and fixes and additions bump the last digit (`0.0.2`).

## [Unreleased]

### Added

- `devhub list` names the store folder on its first line, and
  `devhub list --json` has it as `store`. Then you can see which store a
  command uses, for example when `DEVHUB_HOME` is set in one shell only.
- When an Electron app runs DevHub, the Node line of `devhub doctor` and
  of the Setup page says so, for example `Node 24.22.0, bundled with the
  app`. The app brings its own Node, but `eas` and `npx` still need a Node
  of the system. `DoctorDeps` has the optional `electronVersion` for this.
- `CommandOptions` has the optional `timeoutMs`. `runCommand` stops the
  program after that time, and rejects with the new `CommandTimeoutError`.
  The default is 15 minutes.

### Changed

- The second line of `devhub --help` says what DevHub does: "Keep every Expo
  development build, and open any one on a simulator."
- `StoreLockedError` has the path of the lock file as `file`, and its
  constructor takes it as the second argument.
- `devhub sync` exits with `3`, not `1`, when another sync holds the store
  lock. A script or a scheduled task can then tell a busy store from a
  failure, and try again later.
- The messages that the `devhub ui` page also shows don't say "run the
  command again", because the page has no command. A message of an
  install says "start the install again", and a message of a sync says
  "start the sync again". The messages that more than one command gives,
  for example when DevHub can't find adb or xcrun, say "try again". When
  DevHub runs on a Node that is too old, the Node check says "start DevHub
  again", because a new check runs on the same Node.
- A message that tells you to set `PATH`, `ANDROID_HOME`, or `DEVHUB_HOME`
  also says what to do after a change to a shell profile: open a new
  terminal, or quit the DevHub app and open it again. A terminal and the
  app read the profile only when they start.
- Each progress line of `devhub sync` starts with the name of the project
  folder, so `devhub sync --all` shows which project it syncs. A download
  line gives the count, the platform, and the short build ID, for example
  `my-app: downloading build 1 of 2, Android 4f1c2a9e.`
- While a sync runs, the toolbar of the `devhub ui` page shows the newest
  progress line next to Sync, in place of the EAS login state. Before,
  only the terminal of `devhub ui` showed the progress.
- `installProblem` in `devhub list --json` and `devhub match --json` names
  no build ID. It starts with "This build", because the record has `id`,
  and the page shows it under the row of the build. `devhub install` still
  names the full ID in its own message, because there the ID is the input.
- The `devhub ui` page uses the colors of DevHub: an amber accent on grey
  surfaces, in light and dark mode. The toolbar shows the DevHub mark.
- The `devhub ui` page has a sidebar. A row at the top selects one
  project or all projects, from a panel with the initials of each project.
  Under it are the builds of the selection with their count, each device
  with the icon of its platform and its state, and Setup with the count of
  warnings and failures. Settings at the end selects the appearance
  (System, Light, or Dark), and shows the store folder with a button that
  copies its path. The appearance stays when `devhub ui` starts again, and
  the desktop app follows it. Each item opens its page, and the sidebar
  and the page scroll separately. The toolbar shows the EAS login state,
  Sync, and Refresh. In a narrow window, a menu button opens the sidebar,
  and the EAS login state and Sync are at the top of the page.
- Each page of `devhub ui` starts with four facts about what it shows. The
  builds: the count for each platform, the latest build, the size of the
  builds, and the next EAS expiry. The devices: the ready devices, each
  platform, and the devices that need a fix. Setup: the checks, the time
  of the last check, and the count of each state.
- In a wide window, the `devhub ui` page shows the builds as one table,
  with one row for each build, a row with the name of each project above
  its builds, and a column for the start of the fingerprint. The full hash
  shows when you put the pointer on it.
- The `devhub ui` page cuts no text in a narrow column: each device shows
  its full name, its ID, and its fix, and each build shows its full
  profile. Setup shows one row for each check, with the fix of each
  warning and failure under its row.
- The `devhub ui` page shows icons in color, one color for one meaning:
  Android and iOS, an EAS or a local build, the state of each device and
  each check, and an expired EAS copy. The icons are SVG, and the page
  bundles only the icons that it uses, so the package gets no font file.
- The `devhub ui` page uses smaller text and smaller corners, for a
  desktop window. The toolbar and the sidebar share one frame color, and
  the page sits on a panel inside the frame. Sync is a filled button.
- The `devhub ui` page shows the state of a sync in a message at the
  bottom of the window, not in a card above the builds, so the page does
  not move. When the sync ends, Show opens the project of a new build, and
  Details shows the message of a project or a build that failed.
- The `devhub ui` page has an install target for each platform: one
  Android emulator or device, and one iOS simulator. The toolbar names
  each target, and a menu there changes it. The menu shows the target of
  each platform as selected, and a screen reader hears which device is
  the target. Install on a build then
  installs on the target of its platform with one click, and its tooltip
  names the device. When only one device of a platform is ready, it is
  the target. The sidebar marks each target.
- The `devhub ui` page uses short animations. A page and its rows fade
  in, the mark of the selected item moves in the sidebar, a value rises
  into place when it changes, the check results show one by one, and the
  bar on the top edge moves while a sync runs. A new build from a sync has
  an amber tint for a short time. With the reduce motion setting of the
  system on, the page shows each change at once.
- The `devhub ui` page shows a date in the 7 days before or after today as
  a relative time, for example "3 hours ago" or "in 5 days", and other
  dates as a short date in the format of the system. In the table, the
  full date and time show when you put the pointer on a date. The CLI
  keeps ISO dates.
- DevHub supports Expo SDK 58, not SDK 52 or later as the docs said
  before. When `devhub match` can't find `expo/fingerprint`, its message
  says to update Expo to SDK 58.

### Fixed

- A command that stops because of an error that DevHub doesn't expect
  prints one message on stderr and exits with `1`. Before, it printed a
  stack trace. The message ends with the address for a bug report.
- `devhub doctor` and the Setup page show each check, also when one check
  stops with an error. That check shows "Not checked" and the error. The
  Store check names the cause when a part of the store path is a file, or
  when your user can't open a folder of the store. Before, the doctor
  stopped with a stack trace, and the Setup page showed only the error.
- DevHub stops a tool that doesn't end in its time limit: 60 seconds for a
  question such as `adb devices`, 5 minutes for eas-cli, and 15 minutes
  for an install, an unpack, or a pack. Then the command, the page, or the
  cache provider gives a message. Before, a tool that stopped answering
  made DevHub wait with no end, and a sync kept the store lock, so no
  other sync could start.
- Only one sync gets the store lock when more than one sync starts at the
  same time. Before, a sync could take the lock while another sync still
  wrote it, and two syncs that found the lock of a stopped sync could both
  take it. Then a sync could delete a download of the other sync.
- After a restart of the computer, a sync takes the lock of a sync that
  stopped before the restart. Before, when a different program had the
  old process ID, each sync said that another sync runs, until that
  program ended. The message of a sync that finds the lock now names the
  lock file, which you can delete when no sync runs.
- `devhub sync` downloads a build only with https, also after a redirect.
  Before, it followed a redirect to an http address, where somebody on the
  network could change the file before DevHub stored its hash. A server on
  this computer (`127.0.0.1`, `::1`, or `localhost`) can still use http.
  The error names only the address of the server, not the full URL, which
  can hold a token.
- The cache provider checks the SHA-256 hash of a stored build before it
  gives the build to `npx expo run:*`, the same as `devhub install`. A
  build whose file changed after DevHub stored it gets a warning, and the
  next build that fits serves the run, or Expo CLI builds the app. Such a
  build also does not count as a copy of a new build, so DevHub stores the
  new build. Before, the cache provider used the file with no check.
- On Linux, `devhub ui` opens the browser with a link that has a code,
  not the token. The page gives the code to the server for the token, one
  time and only in the first 60 seconds. Before, the token was in the
  arguments of `xdg-open` and of a browser that it started, where another
  user of the computer can read it. The URL that `devhub ui` prints still
  has the token, and macOS, Windows, and `--no-open` don't change.
- An iOS install deletes the temporary folders in `extracted/` that an
  earlier unpack left when DevHub stopped at once, for example after a
  force quit. Each folder can hold a full app. A folder of an unpack that
  runs now stays.

## [0.0.0-alpha.1] - 2026-10-20

The second alpha. DevHub finds the stored build that matches the native
code of a project, keeps each build that `npx expo run:*` makes, and checks
the tools that it needs. The launch of an app is not in this version.

Three checks are open. A CI run of the cache provider passed on Android, and
no run on iOS has passed yet. The provider uses the same code on both
platforms. `devhub match` gave the same hashes as `@expo/fingerprint` on a
real project, but no manual run has compared it with the fingerprint of a
real EAS build. On Windows, no manual run has confirmed that `devhub ui`
gives the browser its token.

### Added

- `devhub match` calculates the native fingerprint of the project in the
  current folder, with the project's own `expo/fingerprint` and the options
  of eas-cli, and shows the stored builds with the same fingerprint. A
  match needs no new build. It accepts `--platform <name>` and `--json`,
  and exits with `1` when no stored build matches. It stops when
  `@expo/fingerprint` finds no native inputs in the project, because that
  hash is the same for each such project, and it would match the builds of
  a different app.
- `@rootnative/devhub/cache-provider`, an Expo build cache provider. Add it
  to `buildCacheProvider` in the app config, and `npx expo run:android` and
  `npx expo run:ios` store each new build in the DevHub store. A later run
  with the same fingerprint and variant installs the stored build, and does
  not build the app. On Android the stored APK must have native code for
  each ready device. On iOS a Mac with the same architecture must have made
  it. The provider uses the per-platform fingerprint of `devhub match`. In
  a managed project, it does not store a build when the app config is newer
  than the last prebuild, because Expo CLI then builds the old native
  folder with the new fingerprint.
- The store holds local builds: builds that `npx expo run:*` made.
  `storeLocalBuild` copies an APK with the ABIs of its native code, or packs
  a `.app` folder into a `.tar.gz`, and gives the build a new UUID. `list`,
  `where`, `install`, `match`, and the `devhub ui` page show a local build
  with the profile `local` and its variant.
- `devhub doctor` checks Node, the store folder, eas-cli and its login,
  adb, and on macOS Xcode, and gives the fix for each problem. Each check
  is `ok`, `warn`, `fail`, or `skip`. A warning stops one feature, and a
  failure stops DevHub. The exit code is `1` when a check fails. It
  accepts `--json`. `devhub ui` serves it as `GET /api/doctor`, and the
  page shows it in a Setup section. The page runs the checks only on a
  click.
- `devhub whoami` shows the EAS login state: `signed-in` with the user
  name, `signed-out`, `no-cli`, or `failed`, with the fix. The exit code is
  `1` without a login. It accepts `--json`. `devhub ui` serves it as
  `GET /api/whoami`.
- The page of `devhub ui` shows the EAS login state under the Builds
  title. Without a login, the Sync button is off, and its tooltip gives
  the fix.
- `devhub install` and the install button of `devhub ui` compare the
  SHA-256 of the stored file with the record before the install, and refuse
  a file that differs. The message names both hashes and the fix.
- The public docs site at https://rootnative.github.io/devhub/. The README
  files link to it, and `homepage` in the package points at it.
- The core exports for these features:
  - Match: `findProjectRoot`, `resolveFingerprintModule`,
    `projectFingerprint`, `matchBuilds`, `matchesFingerprint`, and
    `hasMatch`.
  - Local builds and the cache provider: `createCacheProvider`,
    `storeLocalBuild`, `apkAbis`, `buildSummary`, `isLocalRecord`,
    `tarCreateCommand`, `adbAbiListCommand`, `primaryAbi`, and
    `ANDROID_ABIS`.
  - Doctor: `doctor`, `doctorPassed`, `NODE_MINIMUM`,
    `adbVersionCommand`, `parseAdbVersion`, `xcodeVersionCommand`, and
    `parseXcodeVersion`.
  - Login: `whoami` and `canSync`.

### Changed

- Each build in `devhub list --json` has `source`, `"eas"` or `"local"`. A
  local build has `local` in place of `eas`. A script that reads `eas` from
  each build must check `source` first.
- In the core types, `ListedBuild` and `BuildRecord` are unions of an EAS
  build and a local build. TypeScript code that reads `eas` must narrow the
  type first, with `source` or with `isLocalRecord`.
- A local build record has `schemaVersion` 2. DevHub `0.0.0-alpha.0` does
  not read it, and `devhub list` of that version says that a newer DevHub
  wrote it. EAS build records keep `schemaVersion` 1.

### Fixed

- The sync reads "Not logged in" on stdout, where eas-cli 16 writes it. A
  sync with no login showed the exit code and the npm warnings instead of
  the login message.
- DevHub drops the `npm_config_*` variables of a package manager script
  from the environment of each child. npx warned about each pnpm value,
  and the warnings hid the message of eas-cli.
- The two eas-cli messages say "in a terminal" and "start the sync again",
  because the sync can start from the page.
- `llms.txt` lists the full core API. The list in `0.0.0-alpha.0` did not
  have each exported name.

## [0.0.0-alpha.0] - 2026-10-19

The first alpha. DevHub keeps your EAS dev client builds, installs a stored
build on a device that runs now, and shows the builds and the devices on a
local page. The fingerprint match, the store of local `npx expo run:*`
builds, and the launch of an app are not in this version.

On Windows, no manual run has confirmed that `devhub ui` gives the browser
its token. If the page asks for the token, open the URL that `devhub ui`
prints.

### Added

- The `devhub` CLI with `--help` and `--version`.
- `devhub sync` downloads each finished EAS dev client build of the current
  project that the store does not have. It reads the dev client profiles
  from `eas.json`, with `extends` and the `android` and `ios` blocks, the
  same as eas-cli. It accepts `--profile <name>`, `--dry-run`, and `--json`.
  It runs `eas` from `PATH`, or `npx --yes eas-cli` when `eas` is not on
  `PATH`.
- `devhub sync --all` syncs each project folder that `devhub sync` saw
  before. A project that fails does not stop the others.
- `devhub list` shows the stored builds. `--json` prints each record with
  the path of its file. A build that `devhub install` refuses on this
  system also gets `installProblem`: the reason and the fix.
- `devhub where <id>` prints the path of a stored build file. `<id>` is the
  EAS build ID, or a unique start of it.
- `devhub devices` lists the Android emulators and devices that adb sees,
  with their state, and the fix for a device that is not ready. A ready
  emulator shows its AVD name. On macOS, it also lists the booted iOS
  simulators. It accepts `--json`.
- `devhub install <id>` installs a stored Android `.apk` on a ready Android
  emulator or device, with `adb install -r -d`. On macOS, it installs an iOS
  simulator build on a booted simulator, with `xcrun simctl install`. The
  first install unpacks the archive into `extracted/` in the store, and the
  next install uses it again. `--device <id>` selects the device by its adb
  serial or its simulator UDID when two or more are ready. A `--device` of
  the other platform stops the install. It accepts `--json`. Before it
  looks for a device, it stops for an `.aab`, an iOS device build (`.ipa`),
  or an iOS build on Windows or Linux, and gives the fix. When
  `adb install` fails, it gives the cause and the fix for each common
  failure code. For a signing key conflict or a refused downgrade, it prints
  the `adb uninstall` command, and does not uninstall the app.
- `devhub ui` starts a local server, prints its URL, and opens the DevHub
  page in the browser. The page shows the stored builds of each project
  and the devices that run now, in the light or dark scheme of the system.
  The Install button of a build installs it on the ready device of its
  platform. With two or more ready devices, a menu lists them first. A
  build that `devhub install` refuses shows the reason and the fix. The
  Sync button runs `devhub sync --all`, shows the result of each project,
  and reads the builds again. While another sync runs, it shows the lock
  message.
  The server listens on `127.0.0.1` only. Each run makes a new token, and
  each API call must send it. The API gives the same JSON as `devhub list`,
  `devhub devices`, `devhub install`, and `devhub sync --all` with
  `--json`. It accepts `--port <n>`, `--no-open`, and `--json`.
- The store: one folder for all projects, in the data folder of the OS, or
  in `DEVHUB_HOME`. Each build has a folder with its file and a `build.json`
  that keeps the EAS record without changes. A sync writes `build.json`
  last, so an interrupted sync never leaves a record of a broken file. A
  lock stops a second sync while one runs.
- The core API that the CLI uses: `syncProjects`, `scanStore`, `findBuild`,
  `devClientProfiles`, `resolveHome`, `listDevices`, `selectDevice`,
  `resolveAdb`, `installBuild`, `unpackIosBuild`, and the `eas`, `adb`,
  `simctl`, and `tar` command builders.
- The flows of the CLI commands in the core API: `findStoredBuild`,
  `listBuilds`, `installStoredBuild`, `deviceReport`, and `syncBuilds`. Each
  one returns a result with the JSON of its command, or an error message,
  and writes nothing to stdout or stderr.
- `llms.txt` in the package, for AI agents. It gives the help of each
  command, the type of each `--json` output, and the names of the core API
  of the installed version.
- The runtime dependencies `cross-spawn` and `json5`. On Windows, `eas` is a
  `.cmd` file, and cross-spawn runs it with each argument escaped, with no
  shell string. json5 reads an `eas.json` with comments, which eas-cli
  accepts.

[unreleased]: https://github.com/rootnative/devhub/compare/devhub@0.0.0-alpha.1...HEAD
[0.0.0-alpha.1]: https://github.com/rootnative/devhub/releases/tag/devhub@0.0.0-alpha.1
[0.0.0-alpha.0]: https://github.com/rootnative/devhub/releases/tag/devhub@0.0.0-alpha.0
