import { z } from 'zod'

/** 接口返回的错误码的 schema。前端按错误码选择文案。 */
export const errorCodeSchema = z.enum([
  // 请求参数不符合接口 schema。
  'INVALID_REQUEST',
  // 需要登录。
  'UNAUTHORIZED',
  // 写操作缺少 CSRF token 或 token 不匹配。
  'CSRF_REJECTED',
  // 路径不存在，或当前身份无权访问。
  'NOT_FOUND',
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
  /** 只在 LOGIN_RATE_LIMITED 时出现：多少秒后可以再试。 */
  retryAfterSeconds: z.number().int().nonnegative().optional(),
})

/** 接口出错时的响应体。 */
export type ErrorResponse = z.infer<typeof errorResponseSchema>
