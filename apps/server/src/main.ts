import { runPasswd } from './cli/passwd.ts'
import { DEFAULT_CONFIG_PATH, ConfigError, loadConfig } from './config/load-config.ts'
import { loadOrCreateKey, writeKey } from './data-dir/keys.ts'
import { createApp } from './app.ts'
import { Sandbox } from './sandbox/sandbox.ts'
import { hasWebFiles } from './frontend/frontend-routes.ts'

const SESSION_KEY_FILE = 'session.key'
const DOWNLOAD_LINK_KEY_FILE = 'download-link.key'
/** 安装布局里前端构建产物的位置。 */
const DEFAULT_WEB_DIRECTORY = '/usr/lib/la-manager/web'

const configPath = process.env['LA_MANAGER_CONFIG'] ?? DEFAULT_CONFIG_PATH
const [command] = process.argv.slice(2)

if (command === 'passwd') {
  process.exit(await runPasswd(configPath))
}
if (command !== undefined) {
  console.error(`未知的子命令：${command}。可用的子命令：passwd`)
  process.exit(2)
}

let config
try {
  config = await loadConfig(configPath)
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message)
    process.exit(1)
  }
  throw error
}

let sandbox
try {
  sandbox = await Sandbox.create(config)
} catch (error) {
  console.error(`无法打开根目录：${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
// 进行中的上传只保存在内存里，上次运行留下的临时文件都已无法继续。
await sandbox.clearUploads()
const webDirectory = process.env['LA_MANAGER_WEB_DIR'] ?? DEFAULT_WEB_DIRECTORY
const isWebAvailable = await hasWebFiles(webDirectory)
if (!isWebAvailable) {
  console.error(`没有找到前端文件 ${webDirectory}/index.html，只提供接口和文件链接。`)
}
const { dataDir } = config.server
const app = createApp(config, {
  sessionKey: await loadOrCreateKey(dataDir, SESSION_KEY_FILE),
  downloadLinkKey: await loadOrCreateKey(dataDir, DOWNLOAD_LINK_KEY_FILE),
  saveDownloadLinkKey: (key) => writeKey(dataDir, DOWNLOAD_LINK_KEY_FILE, key),
  sandbox,
  ...(isWebAvailable ? { webDirectory } : {}),
  // 只有 scripts/dev.mjs 设置这个变量：开发时经局域网的 HTTP 地址打开，带 Secure 的 cookie 会被浏览器丢弃。
  isCookieSecure: process.env['LA_MANAGER_INSECURE_COOKIE'] !== '1',
})
const { listen } = config.server
await app.listen(
  listen.kind === 'socket' ? { path: listen.path } : { host: listen.host, port: listen.port },
)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.close().then(
      () => process.exit(0),
      (error: unknown) => {
        app.log.error(error)
        process.exit(1)
      },
    )
  })
}
