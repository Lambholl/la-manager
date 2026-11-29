import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { join, resolve } from 'node:path'
import { CommandLineError, parseCommandLine } from './cli/command-line.ts'
import { runPasswd } from './cli/passwd.ts'
import { ConfigError, loadConfig } from './config/load-config.ts'
import { loadOrCreateKey, writeKey } from './data-dir/keys.ts'
import { createApp } from './app.ts'
import { platform } from './platform/index.ts'
import { Sandbox } from './sandbox/sandbox.ts'
import { hasWebFiles } from './frontend/frontend-routes.ts'

const SESSION_KEY_FILE = 'session.key'
const DOWNLOAD_LINK_KEY_FILE = 'download-link.key'
const EXIT_CODE_FAILURE = 1
const EXIT_CODE_USAGE = 2

/** 启动阶段的已知错误；message 是给人看的说明，不带堆栈。 */
class StartupError extends Error {
  override name = 'StartupError'
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// 打印报错后退出。Platform.shouldPauseOnStartupError 为 true 且标准输入是终端时先等用户按回车，
// 否则双击启动的控制台窗口会在用户看到报错之前关闭。
async function exitWithError(message: string, exitCode: number): Promise<never> {
  console.error(message)
  if (platform.shouldPauseOnStartupError && process.stdin.isTTY) {
    console.error('按回车键退出。')
    const lines = createInterface({ input: process.stdin })
    // 读到一行或标准输入关闭都结束等待。
    await Promise.race([once(lines, 'line'), once(lines, 'close')])
    lines.close()
  }
  process.exit(exitCode)
}

async function startServer(configPath: string): Promise<void> {
  let config
  try {
    config = await loadConfig(configPath)
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new StartupError(error.message, { cause: error })
    }
    throw error
  }

  let sandbox
  try {
    sandbox = await Sandbox.create(config)
  } catch (error) {
    throw new StartupError(`无法打开根目录：${describeError(error)}`, { cause: error })
  }
  // 进行中的上传只保存在内存里，上次运行留下的临时文件都已无法继续。
  await sandbox.clearUploads()
  const webDirectory = resolve(process.env['LA_MANAGER_WEB_DIR'] ?? platform.defaultWebDirectory)
  const isWebAvailable = await hasWebFiles(webDirectory)
  if (!isWebAvailable) {
    console.error(`没有找到前端文件 ${join(webDirectory, 'index.html')}，只提供接口和文件链接。`)
  }
  const { dataDir } = config.server
  const app = createApp(config, {
    sessionKey: await loadOrCreateKey(dataDir, SESSION_KEY_FILE),
    downloadLinkKey: await loadOrCreateKey(dataDir, DOWNLOAD_LINK_KEY_FILE),
    saveDownloadLinkKey: (key) => writeKey(dataDir, DOWNLOAD_LINK_KEY_FILE, key),
    sandbox,
    ...(isWebAvailable ? { webDirectory } : {}),
  })
  const { listen } = config.server
  try {
    // 反向代理以自己的用户连接 socket，所以 socket 对所有用户可读写，和监听本机 TCP 端口时一样。
    await app.listen(
      listen.kind === 'socket'
        ? { path: listen.path, readableAll: true, writableAll: true }
        : { host: listen.host, port: listen.port },
    )
  } catch (error) {
    const address = listen.kind === 'socket' ? listen.path : `${listen.host}:${listen.port}`
    throw new StartupError(`无法监听 ${address}：${describeError(error)}`, { cause: error })
  }

  for (const signal of platform.shutdownSignals) {
    process.once(signal, () => {
      app.close().then(
        () => process.exit(0),
        (error: unknown) => {
          app.log.error(error)
          process.exit(EXIT_CODE_FAILURE)
        },
      )
    })
  }
}

let commandLine
try {
  commandLine = parseCommandLine(process.argv.slice(2))
} catch (error) {
  if (error instanceof CommandLineError) {
    await exitWithError(error.message, EXIT_CODE_USAGE)
  }
  throw error
}
// -c 的相对路径按当前目录换算；配置里的相对路径再按配置文件所在目录换算。
const configPath = resolve(
  commandLine.configPath ?? process.env['LA_MANAGER_CONFIG'] ?? platform.defaultConfigPath,
)

if (commandLine.command === 'passwd') {
  process.exit(await runPasswd(configPath))
}
try {
  await startServer(configPath)
} catch (error) {
  await exitWithError(
    error instanceof StartupError ? error.message : String((error as Error).stack ?? error),
    EXIT_CODE_FAILURE,
  )
}
