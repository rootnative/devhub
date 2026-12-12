---
title: devhub ui
description: Open a local page that shows your stored builds and devices, with an install button and a sync button.
---

# devhub ui

Starts a local server, and opens the DevHub page in your browser. The page
shows the stored builds of each project and the devices that run now. It
installs a build with one click, and syncs each project.

```bash
devhub ui [options]
```

| Option | What it does |
| --- | --- |
| `--port <n>` | The port of the server. The default is a free port. |
| `--no-open` | Print the URL, and do not open the browser. |
| `--json` | Print the URL and the port as JSON. The server then runs until Ctrl+C. |
| `-h`, `--help` | Show the help. |

Press Ctrl+C to stop the server. When a sync or an install runs, the
server stops after it ends. Press Ctrl+C again to stop the server at once.

## The page

The toolbar shows the install target, the EAS login state, Sync, and
Refresh. In a narrow window, the install target, the EAS login state, and
Sync are at the top of the page.

The sidebar shows these items. Click an item to open its page.

- **The project:** the row at the top shows the selected project, or All
  projects. Click it to see the other projects, and click a project to
  show its builds. Put the pointer on a project to see its name.
- **Builds:** the builds of the selected project, with the count.
- **Devices:** one item for each device that runs now, with the icon of
  its platform. A filled dot shows a ready device. A ring in the error
  color shows a device that is not ready. A target icon shows an install
  target. A warning icon on Devices shows that the Devices page has a
  warning.
- **Setup:** after a check, the count of warnings and failures.
- **Settings:** at the end of the sidebar. Select the appearance: System
  (the light or dark mode of your computer), Light, or Dark. Settings also
  shows the store folder, with a button that copies its path. The page
  keeps the appearance in a cookie of `127.0.0.1`, so the choice stays
  when `devhub ui` starts again on another port.

The sidebar and the page scroll separately. In a narrow window, click the
menu button at the start of the toolbar to open the sidebar.

Each page starts with four facts about what it shows:

- **Builds:** the builds of each platform, the latest build, the size of
  the builds, and the next date when EAS deletes its copy of a build.
- **Devices:** the ready devices, the Android and the iOS devices, and the
  devices that need a fix.
- **Setup:** the checks and the time of the last check, and the count of
  each state.

With All projects, the builds page shows a row with the name of each
project above its builds. With a project, it shows the builds of that
project. When a sync removes the selected project, the page shows All
projects. The page reads the devices again when you return to the window,
and when you click Refresh. It does not poll.

In a wide window, the builds are in a table with one row for each build:
the ID, the platform, the profile, the version, the commit, the date, the
EAS expiry, the fingerprint, and the size. A cloud icon on the profile
shows an EAS build, and a laptop icon shows a local build. The fingerprint
column shows the start of the native fingerprint hash. Put the pointer on
it to see the full hash. Builds with the same hash have the same native
code. An expiry date in the past is red, with a line through it: EAS
deleted its copy, and the copy in the store stays. In a narrow window,
each build shows the same values on more than one line.

A date in the 7 days before or after today shows as a relative time, for
example "3 hours ago" or "in 5 days". Other dates show as a short date in
the format of your system, with the year only when it is not the current
year. Put the pointer on a date in the table to see the full date and
time. The CLI shows ISO dates (`2026-11-09`).

The page uses short animations: a page and its rows fade in, the mark of
the selected item moves in the sidebar, and a value rises into place when
it changes. When the reduce motion setting of your system is on, the page
shows each change at once.

### Install a build

Click Install on a build to install it on the install target of its
platform. Put the pointer on Install to see the device.

Each platform has one install target: one Android emulator or device, and
one iOS simulator. The toolbar shows the name of each target. To change a
target, click the toolbar button, and select a device in the menu. The
menu shows the devices of each platform, with a check on each target. A
device that is not ready is off, with its state.

- When only one device of a platform is ready, that device is the target,
  with no selection.
- When two or more devices of a platform are ready and you selected none,
  Install opens a menu of the devices.
- When the target stops or is not ready, the platform goes back to these
  two rules.
- The page keeps the targets until `devhub ui` stops.
- The button is off when no device of the platform is ready.
- A build that `devhub install` refuses has no button. The page shows the
  reason and the fix.
- When an install fails, the page shows the same message as the CLI, as
  text that you can copy.

Only one install runs at a time.

### Sync

The toolbar shows the EAS login state of
[`devhub whoami`](./whoami.md): signed in with the user name, not signed
in, eas-cli not installed, or the check failed. The page runs that check
when it opens, on Refresh, and after a sync that eas-cli refused. Without
a login, the Sync button is off, and its tooltip gives the fix: the
`eas login` command to run in a terminal. The builds and the install need
no login.

Click Sync to run `devhub sync --all`. While the sync runs, a message at
the bottom of the window says so, and a thin bar shows on the top edge of
the page. Next to Sync, the newest progress line takes the place of the
EAS login state, for example
`my-app: downloading build 1 of 2, Android 4f1c2a9e.` It's the same line
that the terminal of `devhub ui` shows. Nothing else on the page moves.
When the sync ends, the message gives the count of new
builds, and the page reads the builds again. Each new build has an amber
tint for a short time.

- Click **Show** to open the builds of the project that got a new build.
- When the sync did not run, or a project or a build failed, click
  **Details** to see the message of each project.

Only one sync runs at a time. When a sync runs from a terminal or from a
second tab, the page shows that message.

### Setup

Open Setup in the sidebar, and click Check to run the checks of
[`devhub doctor`](./doctor.md): Node, the store, eas-cli and its login,
adb, and on macOS Xcode. The page shows one row for each check, with its
state and what DevHub found. The fix of each warning and failure is under
its row. The page runs the checks only on a click, because the EAS check
can use the network. Click Check again after a fix.

## Security

- The server listens on `127.0.0.1` only, never on your network.
- Each run makes a new token, and puts it in the URL after `#token=`. A
  browser does not send this part of the URL to a server, so the token is
  not in a log. Each API call must send the token, so a different page in
  your browser cannot use the API.
- On Linux, another user of the computer can read the arguments of a
  program, so `devhub ui` does not give the token to the browser that it
  opens. The browser gets a link with a code after `#launch=`, and the page
  gives the code to the server for the token. The code works one time,
  and only in the first 60 seconds. When the page says that the link
  opened DevHub already, and you did not open it before, stop `devhub ui`,
  and start it again. The URL in the terminal still has the token.
- Open the URL that `devhub ui` prints. A URL with `localhost` does not
  work, because the server accepts only the host `127.0.0.1`.
- The page loads nothing from the network: no font, no script, and no
  image.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | The server stopped after Ctrl+C. |
| `1` | The server did not start, for example because the port is in use. |
| `2` | A usage error, for example a port that is not a number. |
