import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 仓库根目录的绝对路径。 */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
