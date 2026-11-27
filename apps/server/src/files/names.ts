import type { CreateTarget, Sandbox } from '../sandbox/sandbox.ts'
import { SandboxError } from '../sandbox/errors.ts'

/** findAvailableTarget 最多尝试的编号。 */
export const MAX_NAME_NUMBER = 1000

/**
 * 给名称加上编号：文件加在最后一个扩展名之前（`report (1).txt`），文件夹和没有扩展名的文件加在末尾。
 * 以点开头的名称（`.bashrc`）开头的点不算扩展名。
 */
export function getNumberedName(name: string, isDirectory: boolean, number: number): string {
  const dot = isDirectory ? -1 : name.lastIndexOf('.')
  return dot > 0 ? `${name.slice(0, dot)} (${number})${name.slice(dot)}` : `${name} (${number})`
}

/**
 * 在文件夹里找一个空闲的新建位置：name 本身空闲时用它，否则依次尝试 getNumberedName 的编号 1 到 MAX_NAME_NUMBER。
 *
 * @throws SandboxError 同 Sandbox.resolveCreateTarget；编号用完时为 ALREADY_EXISTS。
 */
export async function findAvailableTarget(
  sandbox: Sandbox,
  rootName: string,
  directoryPath: string,
  name: string,
  isDirectory: boolean,
): Promise<CreateTarget> {
  for (let number = 0; number <= MAX_NAME_NUMBER; number += 1) {
    const candidate = number === 0 ? name : getNumberedName(name, isDirectory, number)
    const target = await sandbox.resolveCreateTarget(
      rootName,
      directoryPath,
      candidate,
      isDirectory,
    )
    if (!(await sandbox.exists(target))) {
      return target
    }
  }
  throw new SandboxError('ALREADY_EXISTS', `No available name for ${name} in ${directoryPath}`)
}
