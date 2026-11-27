import type { ResolvedEntry, Sandbox } from '../sandbox/sandbox.ts'

/** 删除条目时的选项。 */
export interface DiscardOptions {
  /** 配置的 `trash.isEnabled`。 */
  readonly isTrashEnabled: boolean
  /** 不经回收站直接删除。 */
  readonly isPermanent: boolean
  /** 记入回收站的删除时间。 */
  readonly nowMs: number
}

/**
 * 删除条目：回收站开启且没有要求彻底删除时移入回收站，否则彻底删除。
 *
 * @throws SandboxError 同 Sandbox.moveToTrash 和 Sandbox.remove。
 */
export async function discardEntry(
  sandbox: Sandbox,
  entry: ResolvedEntry,
  options: DiscardOptions,
): Promise<void> {
  await (options.isTrashEnabled && !options.isPermanent
    ? sandbox.moveToTrash(entry, options.nowMs)
    : sandbox.remove(entry))
}
