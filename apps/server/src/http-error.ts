import type { ErrorCode } from '@la-manager/shared'

/** 路由处理中要以指定状态码和错误码返回给客户端的错误。 */
export class HttpError extends Error {
  override name = 'HttpError'

  readonly statusCode: number
  readonly code: ErrorCode
  /** 只用于 LOGIN_RATE_LIMITED：多少秒后可以再试，同时写进 Retry-After 响应头。 */
  readonly retryAfterSeconds: number | undefined

  constructor(statusCode: number, code: ErrorCode, retryAfterSeconds?: number) {
    super(code)
    this.statusCode = statusCode
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}
