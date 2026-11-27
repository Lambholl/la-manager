import { z } from 'zod'

/** 会话接口的路径：GET 查看登录状态，POST 登录，DELETE 登出。 */
export const SESSION_PATH = '/api/session'

/** 写操作携带 CSRF token 的请求头。 */
export const CSRF_HEADER = 'x-csrf-token'

/** 登录请求体的 schema。 */
export const loginRequestSchema = z.object({
  username: z.string(),
  password: z.string(),
  /** 勾选“保持登录”：浏览器关闭后会话仍然有效。 */
  isPersistent: z.boolean(),
})

/** 登录请求体。 */
export type LoginRequest = z.infer<typeof loginRequestSchema>

/** 查看登录状态和登录成功时响应的 schema。 */
export const sessionResponseSchema = z.discriminatedUnion('identity', [
  z.object({
    identity: z.literal('admin'),
    username: z.string(),
    /** 写操作要在 CSRF_HEADER 请求头里带上这个值。 */
    csrfToken: z.string(),
  }),
  z.object({
    identity: z.literal('visitor'),
    /** 是否有公开根目录；没有时界面只显示登录页。 */
    hasPublicRoot: z.boolean(),
  }),
])

/** 查看登录状态和登录成功时的响应。 */
export type SessionResponse = z.infer<typeof sessionResponseSchema>
