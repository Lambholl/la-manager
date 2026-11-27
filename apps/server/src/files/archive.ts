import { SandboxError } from '../sandbox/errors.ts'
import type { ResolvedPath, Sandbox } from '../sandbox/sandbox.ts'
import type { ZipEntry } from './zip.ts'

/** 打包下载选中的一项。 */
export interface ArchiveItem {
  /** 选中的文件或文件夹，最后一级是符号链接时已跟随。 */
  readonly resolved: ResolvedPath
  /** 它在归档里的名称。 */
  readonly name: string
  readonly modifiedAtMs: number
}

// 列出之后又变了的文件：被删除、被换成别的类型或符号链接、命中排除规则，或者服务进程没有读取权限。
const SKIPPED_OPEN_ERRORS = new Set(['ENOENT', 'ENOTDIR', 'ELOOP', 'EACCES', 'EPERM'])

function isSkippedOpenError(error: unknown): boolean {
  return (
    error instanceof SandboxError ||
    SKIPPED_OPEN_ERRORS.has(String((error as NodeJS.ErrnoException).code))
  )
}

async function* openFileEntry(
  sandbox: Sandbox,
  rootName: string,
  segments: readonly string[],
  path: string,
): AsyncGenerator<ZipEntry> {
  let handle: Awaited<ReturnType<Sandbox['openForRead']>>
  try {
    handle = await sandbox.openForRead(await sandbox.resolve(rootName, segments.join('/')))
  } catch (error) {
    if (isSkippedOpenError(error)) {
      return
    }
    throw error
  }
  // 流结束或销毁时关闭文件句柄；下载中途断开时由 finally 销毁。
  const stream = handle.createReadStream()
  try {
    const { size, mtimeMs } = await handle.stat()
    yield { path, isDirectory: false, modifiedAtMs: mtimeMs, size, data: stream }
  } finally {
    stream.destroy()
  }
}

/**
 * 列出打包下载的条目：选中的文件，选中的文件夹本身，以及 Sandbox.walk 返回的其中全部内容。
 * 条目路径以 ArchiveItem.name 开头。跳过不是文件也不是文件夹的条目，以及列出之后打不开的文件。
 */
export async function* listArchiveEntries(
  sandbox: Sandbox,
  items: readonly ArchiveItem[],
): AsyncGenerator<ZipEntry> {
  for (const { resolved, name, modifiedAtMs } of items) {
    if (!resolved.isDirectory) {
      yield* openFileEntry(sandbox, resolved.rootName, resolved.segments, name)
      continue
    }
    yield { path: name, isDirectory: true, modifiedAtMs, size: 0, data: undefined }
    const baseLength = resolved.segments.length
    for await (const entry of sandbox.walk(resolved)) {
      const path = [name, ...entry.segments.slice(baseLength)].join('/')
      if (entry.kind === 'directory') {
        yield {
          path,
          isDirectory: true,
          modifiedAtMs: entry.modifiedAtMs,
          size: 0,
          data: undefined,
        }
      } else if (entry.kind === 'file') {
        yield* openFileEntry(sandbox, resolved.rootName, entry.segments, path)
      }
    }
  }
}
