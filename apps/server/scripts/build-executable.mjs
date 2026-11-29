// 把 out/la-manager.mjs 打成内嵌 Node 的可执行文件，先运行 build.mjs。
// 用法：node build-executable.mjs [linux-x64|win-x64]，默认 linux-x64。
// linux-x64 输出 out/la-manager，win-x64 输出 out/la-manager.exe；两者都可以在任一系统上交叉打包。
import { exec } from '@yao-pkg/pkg'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const NODE_RANGE = 'node24'
const OUTPUT_NAMES = new Map([
  ['linux-x64', 'la-manager'],
  ['win-x64', 'la-manager.exe'],
])

const [target = 'linux-x64'] = process.argv.slice(2)
const outputName = OUTPUT_NAMES.get(target)
if (outputName === undefined) {
  console.error(
    `Unknown target: ${target}. Expected one of: ${[...OUTPUT_NAMES.keys()].join(', ')}`,
  )
  process.exit(2)
}

await exec([
  join(APP_ROOT, 'out', 'la-manager.mjs'),
  '--targets',
  `${NODE_RANGE}-${target}`,
  '--output',
  join(APP_ROOT, 'out', outputName),
  // 编成 V8 字节码后，生成错误堆栈时内嵌 Node 会直接崩溃；源码本来就公开，以源码形式打包。
  '--no-bytecode',
  '--public',
])
