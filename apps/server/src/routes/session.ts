import { timingSafeEqual } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { SESSION_PATH, loginRequestSchema } from '@la-manager/shared'
import type { SessionResponse } from '@la-manager/shared'
import { getPermissionSettings, setSessionCookie } from '../auth/auth-hooks.ts'
import { formatClearedSessionCookie } from '../auth/cookies.ts'
import type { LoginLimiter } from '../auth/login-limiter.ts'
import { verifyPassword } from '../auth/password.ts'
import type { Session, SessionCodec } from '../auth/session.ts'
import type { Config } from '../config/schema.ts'
import { HttpError } from '../http-error.ts'

/** 会话路由需要的依赖。 */
export interface SessionRouteDependencies {
  readonly config: Config
  readonly sessionCodec: SessionCodec
  readonly loginLimiter: LoginLimiter
  readonly clock: () => number
  /** 写一行认证日志，格式见 formatLoginFailure。 */
  readonly writeAuthLog: (line: string) => void
  /** 会话 cookie 是否带 `Secure`。 */
  readonly isCookieSecure: boolean
}

/** 登录失败日志的一行，供 fail2ban 等工具按固定格式匹配客户端 IP。 */
export function formatLoginFailure(clientIp: string): string {
  return `login_failed ip=${clientIp}`
}

function isSameText(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual)
  const expectedBytes = Buffer.from(expected)
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes)
}

/** 注册 SESSION_PATH 的 GET（查看登录状态）、POST（登录）和 DELETE（登出）。 */
export function registerSessionRoutes(
  app: FastifyInstance,
  dependencies: SessionRouteDependencies,
): void {
  const { config, sessionCodec, loginLimiter, clock, writeAuthLog } = dependencies
  const hasPublicRoot = config.roots.some((root) => root.isPublic)
  const permissionSettings = getPermissionSettings(config)

  const describeAdmin = (session: Session): SessionResponse => ({
    identity: 'admin',
    username: config.auth.username,
    csrfToken: session.csrfToken,
    permissionSettings,
    isTrashEnabled: config.trash.isEnabled,
  })

  app.get(SESSION_PATH, { config: { operation: 'session' } }, (request): SessionResponse =>
    request.session === null
      ? { identity: 'visitor', hasPublicRoot, permissionSettings }
      : describeAdmin(request.session),
  )

  app.post(SESSION_PATH, { config: { operation: 'session' } }, async (request, reply) => {
    const { clientIp } = request
    const check = loginLimiter.check(clientIp, clock())
    // 限制期内不检查密码，正确的密码同样被拒绝，攻击者无法借此试出密码。
    if (!check.isAllowed) {
      const retryAfterSeconds = Math.ceil(check.retryAfterMs / 1000)
      throw new HttpError(429, 'LOGIN_RATE_LIMITED', retryAfterSeconds)
    }
    const body = loginRequestSchema.safeParse(request.body)
    if (!body.success) {
      throw new HttpError(400, 'INVALID_REQUEST')
    }
    const { passwordHash, username } = config.auth
    if (passwordHash === '') {
      throw new HttpError(409, 'PASSWORD_NOT_SET')
    }
    // 用户名错误时也计算一次哈希，响应时间不暴露用户名是否正确。
    const isPasswordCorrect = await verifyPassword(body.data.password, passwordHash)
    if (!isSameText(body.data.username, username) || !isPasswordCorrect) {
      loginLimiter.recordFailure(clientIp, clock())
      writeAuthLog(formatLoginFailure(clientIp))
      throw new HttpError(401, 'INVALID_CREDENTIALS')
    }
    loginLimiter.recordSuccess(clientIp)
    const issued = sessionCodec.issue(body.data.isPersistent, clock())
    setSessionCookie(reply, issued.cookieValue, issued.session, dependencies.isCookieSecure)
    return describeAdmin(issued.session)
  })

  app.delete(
    SESSION_PATH,
    { config: { operation: 'session' } },
    async (_request, reply: FastifyReply) => {
      reply.header('set-cookie', formatClearedSessionCookie(dependencies.isCookieSecure))
      await reply.code(204).send()
    },
  )
}
