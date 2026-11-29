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
 * 名称不能用于服务所在系统为 400 INVALID_NAME，写入目标被排除为 403 PATH_EXCLUDED，不能创建符号链接为 403 SYMLINK_NOT_PERMITTED，超过读取或写入上限为 413 FILE_TOO_LARGE。
 */
export function fromSandboxError(error: SandboxError): HttpError {
  switch (error.code) {
    case 'INVALID_PATH':
      return new HttpError(400, 'INVALID_REQUEST')
    case 'INVALID_NAME':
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
    case 'SYMLINK_NOT_PERMITTED':
      return new HttpError(403, error.code)
    case 'ALREADY_EXISTS':
    case 'CROSS_DEVICE':
    case 'CONTAINS_EXCLUDED':
      return new HttpError(409, error.code)
    case 'TOO_LARGE':
      return new HttpError(413, 'FILE_TOO_LARGE')
  }
}

/**
 * 把文件系统错误转成响应：服务进程没有权限时为 403 PERMISSION_DENIED，文件被其他程序占用（`EBUSY`）时为
 * 409 ENTRY_BUSY；其他错误返回 null。
 */
export function fromFileSystemError(error: unknown): HttpError | null {
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'EACCES' || code === 'EPERM') {
    return new HttpError(403, 'PERMISSION_DENIED')
  }
  return code === 'EBUSY' ? new HttpError(409, 'ENTRY_BUSY') : null
}
