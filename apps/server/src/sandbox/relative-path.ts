import { platform } from '../platform/index.ts'
import { SandboxError } from './errors.ts'

/**
 * 把接口传来的相对路径拆成路径段。段之间用 `/` 分隔，开头、结尾和连续的 `/` 被忽略；空字符串表示根目录本身。
 *
 * @throws SandboxError INVALID_PATH：含空字节、`.` 或 `..` 段时抛出。
 * @throws SandboxError INVALID_NAME：某一段不能作为这个系统上的条目名称（Platform.isEntryNameAllowed）时抛出。
 */
export function splitRelativePath(path: string): readonly string[] {
  if (path.includes('\0')) {
    throw new SandboxError('INVALID_PATH', 'Path contains a NUL byte')
  }
  const segments = path.split('/').filter((segment) => segment !== '')
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new SandboxError('INVALID_PATH', `Path contains a dot segment: ${path}`)
  }
  // Windows 上 `\` 也是分隔符，`a\..\..` 这样的段要在这里拦下，不能交给文件系统解释。
  if (!segments.every((segment) => platform.isEntryNameAllowed(segment))) {
    throw new SandboxError('INVALID_NAME', `Path contains an invalid name: ${path}`)
  }
  return segments
}

/**
 * 检查新建条目的名称：一个非空的路径段，并且能作为这个系统上的条目名称（Platform.isEntryNameAllowed）。
 *
 * @throws SandboxError INVALID_PATH：名称为空、是 `.` 或 `..`、含 `/` 或空字节时抛出。
 * @throws SandboxError INVALID_NAME：这个系统不允许这个名称时抛出。
 */
export function assertEntryName(name: string): void {
  if (name === '' || name === '.' || name === '..' || name.includes('/') || name.includes('\0')) {
    throw new SandboxError('INVALID_PATH', `Invalid entry name: ${JSON.stringify(name)}`)
  }
  if (!platform.isEntryNameAllowed(name)) {
    throw new SandboxError('INVALID_NAME', `Name not allowed here: ${JSON.stringify(name)}`)
  }
}
