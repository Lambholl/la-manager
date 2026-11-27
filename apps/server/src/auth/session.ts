import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'
import { z } from 'zod'

/** 会话在最后一次续期后多久失效。 */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
/** 会话签发超过这么久后，下一次请求时续期。 */
export const SESSION_RENEW_INTERVAL_MS = 24 * 60 * 60 * 1000

const IV_LENGTH = 12
const TAG_LENGTH = 16
const ASSOCIATED_DATA = Buffer.from('la-manager session v1')

const payloadSchema = z.object({
  issuedAtMs: z.number(),
  isPersistent: z.boolean(),
  csrfToken: z.string(),
  passwordTag: z.string(),
})

/** 已登录管理员的会话。 */
export interface Session {
  /** 写操作要在请求头里带上的 CSRF token；续期时不变。 */
  readonly csrfToken: string
  /** 勾选了“保持登录”：cookie 带过期时间，浏览器关闭后仍然有效。 */
  readonly isPersistent: boolean
  readonly issuedAtMs: number
}

/** 签发的会话和写进 cookie 的值。 */
export interface IssuedSession {
  readonly session: Session
  readonly cookieValue: string
}

/**
 * 会话 cookie 的加密和解密。cookie 内容用 AES-256-GCM 加密并认证，服务端不保存会话；
 * 会话绑定创建时的密码哈希，密码哈希变化后已有会话全部失效。
 */
export class SessionCodec {
  readonly #key: Buffer
  readonly #passwordTag: string

  /**
   * @param key 32 字节密钥。
   * @param passwordHash 配置文件里的密码哈希。
   */
  constructor(key: Buffer, passwordHash: string) {
    this.#key = key
    this.#passwordTag = createHmac('sha256', key)
      .update(passwordHash)
      .digest()
      .subarray(0, 16)
      .toString('base64url')
  }

  /** 登录成功后签发新会话，生成新的 CSRF token。 */
  issue(isPersistent: boolean, nowMs: number): IssuedSession {
    const csrfToken = randomBytes(24).toString('base64url')
    return this.#encode({ csrfToken, isPersistent, issuedAtMs: nowMs })
  }

  /** 续期：保留 CSRF token 和“保持登录”，签发时间改为 nowMs。 */
  renew(session: Session, nowMs: number): IssuedSession {
    return this.#encode({ ...session, issuedAtMs: nowMs })
  }

  /**
   * 解开 cookie 里的会话。
   *
   * @returns cookie 被篡改、不是本密钥签发、已过 SESSION_TTL_MS，或签发后密码哈希变了时返回 null。
   */
  decode(cookieValue: string, nowMs: number): Session | null {
    const data = Buffer.from(cookieValue, 'base64url')
    if (data.length <= IV_LENGTH + TAG_LENGTH) {
      return null
    }
    let plaintext: Buffer
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.#key, data.subarray(0, IV_LENGTH))
      decipher.setAAD(ASSOCIATED_DATA)
      decipher.setAuthTag(data.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH))
      plaintext = Buffer.concat([
        decipher.update(data.subarray(IV_LENGTH + TAG_LENGTH)),
        decipher.final(),
      ])
    } catch {
      // 认证失败：cookie 被改过，或由轮换前的密钥签发。
      return null
    }
    const parsed = payloadSchema.safeParse(JSON.parse(plaintext.toString('utf8')))
    if (!parsed.success) {
      return null
    }
    const { passwordTag, ...session } = parsed.data
    const isPasswordUnchanged =
      passwordTag.length === this.#passwordTag.length &&
      timingSafeEqual(Buffer.from(passwordTag), Buffer.from(this.#passwordTag))
    if (!isPasswordUnchanged || nowMs >= session.issuedAtMs + SESSION_TTL_MS) {
      return null
    }
    return session
  }

  #encode(session: Session): IssuedSession {
    const iv = randomBytes(IV_LENGTH)
    const cipher = createCipheriv('aes-256-gcm', this.#key, iv)
    cipher.setAAD(ASSOCIATED_DATA)
    const payload = JSON.stringify({ ...session, passwordTag: this.#passwordTag })
    const ciphertext = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()])
    const cookieValue = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
    return { session, cookieValue }
  }
}
