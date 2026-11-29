import { z } from 'zod'

/** 接口返回的错误码的 schema。前端按错误码选择文案。 */
export const errorCodeSchema = z.enum([
  // 请求参数不符合接口 schema。
  'INVALID_REQUEST',
  // 文件或文件夹名称不能用于服务所在的系统，如 Windows 上含 `:`、`?`，以点或空格结尾，或是 CON、NUL 等设备名。
  'INVALID_NAME',
  // 需要登录。
  'UNAUTHORIZED',
  // 写操作缺少 CSRF token 或 token 不匹配。
  'CSRF_REJECTED',
  // 路径不存在、被排除，或当前身份无权访问。
  'NOT_FOUND',
  // 要求文件夹的接口收到了文件。
  'NOT_A_DIRECTORY',
  // 要求普通文件的接口收到了文件夹、FIFO、套接字或设备文件。
  'NOT_A_FILE',
  // 新建、改名、移动、复制或保存的目标命中排除规则。
  'PATH_EXCLUDED',
  // 目标位置已有同名条目。
  'ALREADY_EXISTS',
  // 移动、移入回收站或上传时，源和目标不在同一个文件系统。
  'CROSS_DEVICE',
  // 把文件夹移动或复制到它自己里面。
  'TARGET_INSIDE_SOURCE',
  // 要覆盖的条目就是被移动、复制的条目，或者包含它。
  'SOURCE_INSIDE_TARGET',
  // 要删除或覆盖的文件夹里有被排除的内容。
  'CONTAINS_EXCLUDED',
  // 服务进程没有读写这个位置的权限。
  'PERMISSION_DENIED',
  // 文件或文件夹正被其他程序使用，暂时不能改名、移动、删除或写入。
  'ENTRY_BUSY',
  // 复制符号链接时，服务进程没有在目标位置创建链接的权限。
  'SYMLINK_NOT_PERMITTED',
  // 文件超过可编辑文本或上传的大小上限，或者上传的一块内容超过约定的大小。
  'FILE_TOO_LARGE',
  // 文件内容不是 UTF-8 文本。
  'NOT_TEXT',
  // 保存时文件已在打开后被修改。
  'FILE_MODIFIED',
  // 上传内容的起始位置大于已收到的字节数。
  'UPLOAD_OFFSET_MISMATCH',
  // 同一次上传的上一块内容还在写入。
  'UPLOAD_BUSY',
  // 请求的字节范围超出文件大小。
  'RANGE_NOT_SATISFIABLE',
  // 下载链接签名不符、已过期或已作废。
  'INVALID_DOWNLOAD_LINK',
  // 请求过于频繁；响应带 retryAfterSeconds。
  'RATE_LIMITED',
  // 用户名或密码错误。
  'INVALID_CREDENTIALS',
  // 配置文件里还没有密码，需要先运行 `la-manager passwd`。
  'PASSWORD_NOT_SET',
  // 登录失败次数过多；响应带 retryAfterSeconds。
  'LOGIN_RATE_LIMITED',
  'INTERNAL_ERROR',
])

/** 接口返回的错误码。 */
export type ErrorCode = z.infer<typeof errorCodeSchema>

/** 接口出错时响应体的 schema。 */
export const errorResponseSchema = z.object({
  code: errorCodeSchema,
  /** 只在 LOGIN_RATE_LIMITED 和 RATE_LIMITED 时出现：多少秒后可以再试。 */
  retryAfterSeconds: z.number().int().nonnegative().optional(),
})

/** 接口出错时的响应体。 */
export type ErrorResponse = z.infer<typeof errorResponseSchema>
