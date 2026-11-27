import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** 密钥的字节数。 */
export const KEY_LENGTH = 32

/**
 * 读取数据目录里的密钥文件；文件不存在时生成随机密钥并以只有属主可读写的权限保存。数据目录不存在时一并创建。
 *
 * @param fileName 密钥文件名，如 `session.key`。
 * @throws Error 文件内容不是 KEY_LENGTH 字节，或读写失败时抛出。
 */
export async function loadOrCreateKey(dataDir: string, fileName: string): Promise<Buffer> {
  const path = join(dataDir, fileName)
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  try {
    await writeFile(path, randomBytes(KEY_LENGTH), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    // 文件已存在时读取原有密钥；两个进程同时启动时，后到的一个读到先到的那份。
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error
    }
  }
  const key = await readFile(path)
  if (key.length !== KEY_LENGTH) {
    throw new Error(`Key file ${path} must contain exactly ${KEY_LENGTH} bytes`)
  }
  return key
}

/**
 * 用 key 替换数据目录里的密钥文件。先写临时文件再改名，写到一半失败时原有密钥不变。
 *
 * @param fileName 密钥文件名，如 `download-link.key`。
 */
export async function writeKey(dataDir: string, fileName: string, key: Buffer): Promise<void> {
  const path = join(dataDir, fileName)
  const temporaryPath = `${path}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(temporaryPath, key, { flag: 'wx', mode: 0o600 })
  await rename(temporaryPath, path)
}
