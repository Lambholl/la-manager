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
 * 不暴露被排除或越界的路径是否存在。其余原因返回同名或对应的错误码：路径写法不对为 400 INVALID_REQUEST，
 * 写入目标被排除为 403 PATH_EXCLUDED，超过读取或写入上限为 413 FILE_TOO_LARGE。
 */
export function fromSandboxError(error: SandboxError): HttpError {
  switch (error.code) {
    case 'INVALID_PATH':
      return new HttpError(400, 'INVALID_REQUEST')
    case 'NOT_A_DIRECTORY':
    case 'NOT_A_FILE':
    case 'TARGET_INSIDE_SOURCE':
    case 'SOURCE_INSIDE_TARGET':
      return new HttpError(400, error.code)
    case 'UNKNOWN_ROOT':
    case 'NOT_FOUND':
    case 'EXCLUDED':
    case 'OUTSIDE_ROOT':
      return new HttpError(404, 'NOT_FOUND')
    case 'TARGET_EXCLUDED':
      return new HttpError(403, 'PATH_EXCLUDED')
    case 'ALREADY_EXISTS':
    case 'CROSS_DEVICE':
    case 'CONTAINS_EXCLUDED':
      return new HttpError(409, error.code)
    case 'TOO_LARGE':
      return new HttpError(413, 'FILE_TOO_LARGE')
  }
}

/** 服务进程没有权限访问文件时的系统错误转成 403 PERMISSION_DENIED；其他错误返回 null。 */
export function fromFileSystemError(error: unknown): HttpError | null {
  const code = (error as NodeJS.ErrnoException).code
  return code === 'EACCES' || code === 'EPERM' ? new HttpError(403, 'PERMISSION_DENIED') : null
}
