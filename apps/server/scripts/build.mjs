// 把后端和全部依赖打成单个 ESM 文件 out/la-manager.mjs。
import { build } from 'esbuild'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

await build({
  entryPoints: [join(APP_ROOT, 'src', 'main.ts')],
  outfile: join(APP_ROOT, 'out', 'la-manager.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // 打进 ESM 包的 CommonJS 依赖会调用 require，用 createRequire 补上。
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: 'warning',
})
