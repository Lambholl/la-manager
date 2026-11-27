import { SandboxError } from './errors.ts'

/**
 * 把接口传来的相对路径拆成路径段。段之间用 `/` 分隔，开头、结尾和连续的 `/` 被忽略；空字符串表示根目录本身。
 *
 * @throws SandboxError INVALID_PATH：含空字节、`.` 或 `..` 段时抛出。
 */
export function splitRelativePath(path: string): readonly string[] {
  if (path.includes('\0')) {
    throw new SandboxError('INVALID_PATH', 'Path contains a NUL byte')
  }
  const segments = path.split('/').filter((segment) => segment !== '')
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new SandboxError('INVALID_PATH', `Path contains a dot segment: ${path}`)
  }
  return segments
}

/**
 * 检查新建条目的名称：一个非空的路径段。
 *
 * @throws SandboxError INVALID_PATH：名称为空、是 `.` 或 `..`、含 `/` 或空字节时抛出。
 */
export function assertEntryName(name: string): void {
  if (name === '' || name === '.' || name === '..' || name.includes('/') || name.includes('\0')) {
    throw new SandboxError('INVALID_PATH', `Invalid entry name: ${JSON.stringify(name)}`)
  }
}
