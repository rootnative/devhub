import { defineConfig } from 'tsup'

export default defineConfig((options) => ({
  entry: {
    index: 'src/index.ts',
    bin: 'src/bin.ts',
    'cache-provider': 'src/cache-provider/index.ts',
  },
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  dts: {
    entry: {
      index: 'src/index.ts',
      'cache-provider': 'src/cache-provider/index.ts',
    },
  },
  // `pnpm run dev` keeps dist/ui/, the page that only the full build copies
  // in. The old chunks of a watch run stay until the next full build.
  clean: !options.watch,
  sourcemap: false,
}))
