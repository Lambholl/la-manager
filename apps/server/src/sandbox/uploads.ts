import { randomBytes } from 'node:crypto'
import { lstat, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { UPLOAD_DIRECTORY_NAME } from './exclusion.ts'

const UPLOAD_DIRECTORY_MODE = 0o700
const ID_RANDOM_BYTES = 16

/** 根目录的上传文件夹。 */
export function getUploadDirectory(rootRealPath: string): string {
  return join(rootRealPath, UPLOAD_DIRECTORY_NAME)
}

/**
 * 确保根目录的上传文件夹存在，不存在时以 0700 权限新建。
 *
 * @returns 上传文件夹的路径。
 * @throws Error 上传文件夹的位置上已有不是文件夹的条目（包括符号链接）时抛出。
 */
export async function ensureUploadDirectory(rootRealPath: string): Promise<string> {
  const directory = getUploadDirectory(rootRealPath)
  await mkdir(directory, { mode: UPLOAD_DIRECTORY_MODE }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error
    }
  })
  // 上传文件夹被换成指向别处的符号链接时，上传的内容会落到根目录之外。
  if (!(await lstat(directory)).isDirectory()) {
    throw new Error(`Upload directory is not a directory: ${directory}`)
  }
  return directory
}

/** 生成上传中文件的标识：32 个十六进制字符。 */
export function createUploadId(): string {
  return randomBytes(ID_RANDOM_BYTES).toString('hex')
}

/** 删除根目录的整个上传文件夹。 */
export async function removeUploadDirectory(rootRealPath: string): Promise<void> {
  await rm(getUploadDirectory(rootRealPath), { recursive: true, force: true })
}
