import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { ScryptOptions } from 'node:crypto'

const SCHEME = 'scrypt'
const SALT_LENGTH = 16
const HASH_LENGTH = 32
// cost 2^16、blockSize 8 约需 64 MiB 内存；参数随哈希保存，以后调整不影响旧哈希。
const DEFAULT_PARAMS: ScryptParams = { cost: 2 ** 16, blockSize: 8, parallelization: 1 }

interface ScryptParams {
  readonly cost: number
  readonly blockSize: number
  readonly parallelization: number
}

function deriveKey(
  password: string,
  salt: Buffer,
  length: number,
  params: ScryptParams,
): Promise<Buffer> {
  // scrypt 需要约 128 × cost × blockSize 字节内存，默认的 maxmem（32 MiB）不够。
  const options: ScryptOptions = { ...params, maxmem: 256 * params.cost * params.blockSize }
  return new Promise((resolve, reject) => {
    scrypt(password, salt, length, options, (error, key) => {
      if (error === null) {
        resolve(key)
      } else {
        reject(error)
      }
    })
  })
}

/**
 * 用 scrypt 和随机盐计算密码哈希。
 *
 * @returns `scrypt:cost:blockSize:parallelization:盐:哈希`，盐和哈希为 base64url；只含 TOML 基本字符串里不需要转义的字符。
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH)
  const hash = await deriveKey(password, salt, HASH_LENGTH, DEFAULT_PARAMS)
  const { cost, blockSize, parallelization } = DEFAULT_PARAMS
  return [
    SCHEME,
    cost,
    blockSize,
    parallelization,
    salt.toString('base64url'),
    hash.toString('base64url'),
  ].join(':')
}

/**
 * 检查密码是否与 hashPassword 生成的哈希匹配。
 *
 * @returns 不匹配，或哈希为空、格式不对时返回 false。
 */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split(':')
  if (parts.length !== 6 || parts[0] !== SCHEME) {
    return false
  }
  const [cost, blockSize, parallelization] = parts.slice(1, 4).map(Number)
  if (
    cost === undefined ||
    blockSize === undefined ||
    parallelization === undefined ||
    ![cost, blockSize, parallelization].every(Number.isInteger)
  ) {
    return false
  }
  const salt = Buffer.from(parts[4] ?? '', 'base64url')
  const expected = Buffer.from(parts[5] ?? '', 'base64url')
  if (expected.length === 0) {
    return false
  }
  const actual = await deriveKey(password, salt, expected.length, {
    cost,
    blockSize,
    parallelization,
  })
  return timingSafeEqual(actual, expected)
}
