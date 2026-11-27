import type { ErrorCode } from '@la-manager/shared'
import type { SandboxError } from './sandbox/errors.ts'

/** 路由处理中要以指定状态码和错误码返回给客户端的错误。 */
export class HttpError extends Error {
  override name = 'HttpError'

  readonly statusCode: number
  readonly code: ErrorCode
  /** 只用于 LOGIN_RATE_LIMITED 和 RATE_LIMITED：多少秒后可以再试，同时写进 Retry-After 响应头。 */
  readonly retryAfterSeconds: number | undefined

  constructor(statusCode: number, code: ErrorCode, retryAfterSeconds?: number) {
    super(code)
    this.statusCode = statusCode
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}

/**
 * 把路径沙箱的拒绝转成响应：路径不存在、被排除、越出根目录和未知根目录都返回相同的 404 NOT_FOUND，
 * 不暴露被排除或越界的路径是否存在；路径写法不对返回 400 INVALID_REQUEST；要求文件夹却是文件时返回 400 NOT_A_DIRECTORY。
 */
export function fromSandboxError(error: SandboxError): HttpError {
  switch (error.code) {
    case 'INVALID_PATH':
      return new HttpError(400, 'INVALID_REQUEST')
    case 'NOT_A_DIRECTORY':
      return new HttpError(400, 'NOT_A_DIRECTORY')
    case 'UNKNOWN_ROOT':
    case 'NOT_FOUND':
    case 'EXCLUDED':
    case 'OUTSIDE_ROOT':
      return new HttpError(404, 'NOT_FOUND')
  }
}
