// 把 out/la-manager.mjs 打成内嵌 Node 的 linux-x64 可执行文件 out/la-manager，先运行 build.mjs。
import { exec } from '@yao-pkg/pkg'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TARGET = 'node24-linux-x64'

await exec([
  join(APP_ROOT, 'out', 'la-manager.mjs'),
  '--targets',
  TARGET,
  '--output',
  join(APP_ROOT, 'out', 'la-manager'),
  // 编成 V8 字节码后，生成错误堆栈时内嵌 Node 会直接崩溃；源码本来就公开，以源码形式打包。
  '--no-bytecode',
  '--public',
])
