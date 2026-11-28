import { SandboxError } from '../sandbox/errors.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'

/**
 * 确保根目录里的文件夹路径存在，逐级新建缺少的文件夹。
 *
 * @param segments 文件夹相对根目录的路径段。
 * @throws SandboxError 同 Sandbox.resolveCreateTarget：路径上某一级是文件时为 NOT_A_DIRECTORY，
 * 要新建的文件夹命中排除规则时为 TARGET_EXCLUDED。
 */
export async function ensureDirectories(
  sandbox: Sandbox,
  rootName: string,
  segments: readonly string[],
): Promise<void> {
  for (let index = 0; index < segments.length; index += 1) {
    const target = await sandbox.resolveCreateTarget(
      rootName,
      segments.slice(0, index).join('/'),
      segments[index] as string,
      true,
    )
    if (!(await sandbox.exists(target))) {
      try {
        await sandbox.createDirectory(target)
      } catch (error) {
        // 同时进行的另一个请求可能在检查之后先建好了这一级。那里如果是文件，
        // 解析下一级或调用方解析其中的目标时会得到 NOT_A_DIRECTORY。
        if (!(error instanceof SandboxError && error.code === 'ALREADY_EXISTS')) {
          throw error
        }
      }
    }
  }
}
