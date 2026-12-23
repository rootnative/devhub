# Contributing to DevHub

Thanks for your help. Keep each change small, so that a reviewer can check it.

## Setup

You need Node.js 24 (the version in `.nvmrc`) and pnpm 10.

```bash
git clone https://github.com/rootnative/devhub.git
cd devhub
pnpm install
```

Run the build from the root, so Turborepo exports the page first. Then run
the CLI from the build:

```bash
pnpm run build
node packages/devhub/dist/bin.js --help
node packages/devhub/dist/bin.js ui
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm run build` | Builds the page and the package with Turborepo |
| `pnpm run dev` | Builds the package in watch mode |
| `pnpm run typecheck` | Runs the type check |
| `pnpm run test` | Runs Vitest |
| `pnpm run lint` | Runs ESLint |
| `pnpm run build:llms` | Writes `packages/devhub/llms.txt` from the build |
| `pnpm run preflight` | Runs each check, in the order of a release |
| `pnpm run docs:dev` | Starts the docs site |
| `pnpm run desktop` | Builds and starts the desktop app |

To run one test file, name the package first:

```bash
pnpm --filter @rootnative/devhub test -- src/__tests__/cli.test.ts
```

## The example app

The cache provider check builds the Expo app in [example/](example/). Run it
through `example/with-store.mjs`, so a test build doesn't go into your own
store.

## Code style

- The code has no semicolons. It uses single quotes and trailing commas.
- After you edit a code file, run Prettier on that file only
  (`npx prettier --write path/to/file.ts`). Prettier doesn't format Markdown
  here, so write it by hand.
