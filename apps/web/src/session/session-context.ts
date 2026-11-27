import type { LoginRequest, RootsResponse, SessionResponse } from '@la-manager/shared'
import { createContext, use } from 'react'
import type { ApiClient } from '../api/api-client.ts'

/** 当前身份、能浏览的根目录，以及登录、退出登录的函数。 */
export interface SessionContextValue {
  session: SessionResponse
  /** 当前身份能浏览的根目录，按配置文件里的顺序。 */
  roots: RootsResponse['roots']
  /** 带着当前身份的 CSRF token 发请求的客户端。 */
  client: ApiClient
  /**
   * 登录，成功后重新读取能浏览的根目录。
   *
   * @throws ApiError 用户名或密码错误、登录被限流等。
   */
  logIn: (request: LoginRequest) => Promise<void>
  /**
   * 退出登录，之后以访客身份重新读取会话和根目录。
   *
   * @throws ApiError 请求失败。
   */
  logOut: () => Promise<void>
}

/** 当前会话，由 SessionProvider 在读取完成后提供。 */
export const sessionContext = createContext<SessionContextValue | null>(null)

/**
 * 取当前会话。
 *
 * @throws Error 组件不在 SessionProvider 之内时抛出。
 */
export function useSession(): SessionContextValue {
  const value = use(sessionContext)
  if (value === null) {
    throw new Error('useSession must be used inside SessionProvider')
  }
  return value
}
