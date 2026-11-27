import type { ConflictPolicy } from '@la-manager/shared'
import type { CreateTarget, ResolvedEntry, Sandbox } from '../sandbox/sandbox.ts'
import { findAvailableTarget } from './names.ts'

/** resolveConflictTarget 的参数。 */
export interface ConflictTargetOptions {
  readonly rootName: string
  /** 目标文件夹相对根目录的路径。 */
  readonly directoryPath: string
  readonly name: string
  readonly isDirectory: boolean
  readonly onConflict: ConflictPolicy
  /** onConflict 为 overwrite 且目标位置已有条目时调用，负责删除已有的条目。 */
  readonly replace: (existing: ResolvedEntry) => Promise<void>
}

/**
 * 按 onConflict 确定放入条目的位置：fail 时直接用 name；rename 时用 findAvailableTarget；
 * overwrite 时用 name，位置上已有条目则交给 replace 删除。
 *
 * @throws SandboxError 同 Sandbox.resolveCreateTarget 和 findAvailableTarget，以及 replace 抛出的错误。
 */
export async function resolveConflictTarget(
  sandbox: Sandbox,
  options: ConflictTargetOptions,
): Promise<CreateTarget> {
  const { rootName, directoryPath, name, isDirectory, onConflict } = options
  if (onConflict === 'rename') {
    return findAvailableTarget(sandbox, rootName, directoryPath, name, isDirectory)
  }
  const target = await sandbox.resolveCreateTarget(rootName, directoryPath, name, isDirectory)
  if (onConflict === 'overwrite' && (await sandbox.exists(target))) {
    await options.replace(await sandbox.resolveEntry(rootName, target.segments.join('/')))
  }
  return target
}
