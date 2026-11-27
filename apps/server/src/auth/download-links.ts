import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

const KEY_CONTEXT = 'la-manager download link v1\0'

const payloadSchema = z.object({ root: z.string(), path: z.string(), expiresAtMs: z.number() })

/** 签名下载链接指向的文件和过期时间。 */
export interface DownloadLinkTarget {
  readonly rootName: string
  /** 相对根目录的路径，段之间用 `/` 分隔。 */
  readonly path: string
  readonly expiresAtMs: number
}

/**
 * 签名下载链接 token 的签发和校验。token 是 base64url 编码的 JSON 加 HMAC-SHA256 签名，服务端不保存链接；
 * 签名密钥由密钥文件和密码哈希共同决定，换密钥或改密码后已签发的 token 全部失效。
 */
export class DownloadLinkSigner {
  readonly #passwordHash: string
  #key: Buffer

  /**
   * @param key 32 字节密钥。
   * @param passwordHash 配置文件里的密码哈希。
   */
  constructor(key: Buffer, passwordHash: string) {
    this.#passwordHash = passwordHash
    this.#key = this.#deriveKey(key)
  }

  /** 换用新的密钥；之前签发的 token 全部失效。 */
  setKey(key: Buffer): void {
    this.#key = this.#deriveKey(key)
  }

  /** 签发 token。 */
  sign(target: DownloadLinkTarget): string {
    const payload = Buffer.from(
      JSON.stringify({ root: target.rootName, path: target.path, expiresAtMs: target.expiresAtMs }),
    ).toString('base64url')
    return `${payload}.${this.#signPayload(payload).toString('base64url')}`
  }

  /**
   * 校验 token。
   *
   * @returns 签名不符（含换过密钥或改过密码）、格式不对或 nowMs 已到过期时间时返回 null。
   */
  verify(token: string, nowMs: number): DownloadLinkTarget | null {
    const [payload = '', signature = '', ...rest] = token.split('.')
    const expected = this.#signPayload(payload)
    const actual = Buffer.from(signature, 'base64url')
    if (
      rest.length > 0 ||
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      return null
    }
    let json: unknown
    try {
      json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    } catch (error) {
      // 签名对得上的 payload 都由 sign 生成，解析失败只可能是密钥泄露后伪造的。
      if (error instanceof SyntaxError) {
        return null
      }
      throw error
    }
    const result = payloadSchema.safeParse(json)
    if (!result.success || nowMs >= result.data.expiresAtMs) {
      return null
    }
    return {
      rootName: result.data.root,
      path: result.data.path,
      expiresAtMs: result.data.expiresAtMs,
    }
  }

  #deriveKey(key: Buffer): Buffer {
    return createHmac('sha256', key)
      .update(KEY_CONTEXT + this.#passwordHash)
      .digest()
  }

  #signPayload(payload: string): Buffer {
    return createHmac('sha256', this.#key).update(payload).digest()
  }
}
