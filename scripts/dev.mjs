// 同时启动后端（文件变化时自动重启）和前端开发服务器。
// 第一次运行时在 dev.local/ 下生成开发配置、根目录和数据目录；Ctrl+C 同时停止两者。
// 带参数 passwd 时只为开发配置设置管理员密码。
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { REPO_ROOT } from './repo-root.mjs'

const DEV_ROOT = join(REPO_ROOT, 'dev.local')
const CONFIG_PATH = join(DEV_ROOT, 'config.toml')
const API_PORT = 8080

async function ensureDevConfig() {
  const filesDirectory = join(DEV_ROOT, 'files')
  const dataDirectory = join(DEV_ROOT, 'data')
  await mkdir(filesDirectory, { recursive: true })
  await mkdir(dataDirectory, { recursive: true })
  if (existsSync(CONFIG_PATH)) {
    return
  }
  const config = [
    '[server]',
    `listen = "127.0.0.1:${API_PORT}"`,
    `dataDir = ${JSON.stringify(dataDirectory)}`,
    '',
    '[auth]',
    'username = "admin"',
    '',
    '[[roots]]',
    'name = "files"',
    `path = ${JSON.stringify(filesDirectory)}`,
    '',
  ].join('\n')
  await writeFile(CONFIG_PATH, config, { encoding: 'utf8', flag: 'wx' })
  console.log(`Created ${CONFIG_PATH}`)
}

function start(filter, script = 'dev') {
  return spawn('pnpm', ['--filter', filter, script], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      LA_MANAGER_CONFIG: CONFIG_PATH,
      // 运行过 pnpm build 后，后端在 API_PORT 上也提供构建好的前端页面。
      LA_MANAGER_WEB_DIR: join(REPO_ROOT, 'apps', 'web', 'dist'),
      LA_MANAGER_DEV_API: `http://127.0.0.1:${API_PORT}`,
      // 会话 cookie 不带 Secure，手机等设备经局域网的 HTTP 地址打开开发服务器时也能登录。
      LA_MANAGER_INSECURE_COOKIE: '1',
    },
  })
}

await ensureDevConfig()
if (process.argv[2] === 'passwd') {
  start('@la-manager/server', 'passwd').on('exit', (code) => {
    process.exitCode = code ?? 1
  })
} else {
  startDevServers()
}

function startDevServers() {
  const children = [start('@la-manager/server'), start('@la-manager/web')]
  for (const child of children) {
    child.on('exit', (code) => {
      for (const other of children) {
        other.kill('SIGTERM')
      }
      process.exitCode = code ?? 1
    })
  }
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      for (const child of children) {
        child.kill('SIGTERM')
      }
    })
  }
}
