import { dirname, join } from 'node:path'
import type { Platform } from './platform.ts'

// 便携布局：配置文件和前端目录都在可执行文件旁边。pkg 打包后 process.execPath 是 la-manager.exe 本身。
const PROGRAM_DIRECTORY = dirname(process.execPath)

/** Windows 的取值，对应便携 zip 的目录布局。 */
export const win32Platform: Platform = {
  defaultConfigPath: join(PROGRAM_DIRECTORY, 'config.toml'),
  defaultWebDirectory: join(PROGRAM_DIRECTORY, 'web'),
  // SIGINT：Ctrl+C；SIGBREAK：Ctrl+Break；SIGHUP：关闭控制台窗口，Windows 在几秒后强制结束进程。
  // Windows 不会发出 SIGTERM。
  shutdownSignals: ['SIGINT', 'SIGBREAK', 'SIGHUP'],
  canListenOnUnixSocket: false,
  // 双击 la-manager.exe 时控制台窗口随进程关闭，不等待的话报错一闪而过。
  shouldPauseOnStartupError: true,
}
