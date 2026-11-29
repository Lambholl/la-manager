import { dirname, join } from 'node:path'
import type { Platform } from './platform.ts'

// 便携布局：配置文件和前端目录都在可执行文件旁边。pkg 打包后 process.execPath 是 la-manager.exe 本身。
const PROGRAM_DIRECTORY = dirname(process.execPath)

// `\` 是路径分隔符，`:` 打开 NTFS 备用数据流，其余是 Win32 文件名里不允许的字符和控制字符。
// eslint-disable-next-line no-control-regex -- 控制字符正是要拒绝的内容。
const FORBIDDEN_CHARACTERS = /[\\:<>"|?*\x01-\x1f]/
// Win32 会去掉名称末尾的点和空格，`a.` 和 `a` 指同一个文件。
const TRAILING_DOT_OR_SPACE = /[. ]$/
// 设备名带不带扩展名都指向设备（`NUL.txt` 也是 NUL），名称和扩展名之间的空格同样被忽略。
const DEVICE_NAME = /^(?:CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³]) *(?:\..*)?$/i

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
  hasNoFollowFlag: false,
  hasShortNameAliases: true,
  isEntryNameAllowed: (name) =>
    !FORBIDDEN_CHARACTERS.test(name) &&
    !TRAILING_DOT_OR_SPACE.test(name) &&
    !DEVICE_NAME.test(name),
  // NTFS 不区分大小写。按 Unicode 小写比较，与 NTFS 的大写表只在少数非 ASCII 字符上不同；
  // 回收站等内部目录名都是 ASCII，不受影响。
  areNamesEqual: (first, second) => first.toLowerCase() === second.toLowerCase(),
}
