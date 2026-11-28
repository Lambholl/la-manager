import { timingSafeEqual } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { CSRF_HEADER, canAccessRoot, isOperationAllowed } from '@la-manager/shared'
import type { Identity, Operation, PermissionSettings } from '@la-manager/shared'
import type { Config } from '../config/schema.ts'
import { HttpError } from '../http-error.ts'
import { ClientIpResolver } from './client-ip.ts'
import { SESSION_COOKIE_NAME, formatSessionCookie, readCookie } from './cookies.ts'
import { SESSION_RENEW_INTERVAL_MS, SESSION_TTL_MS } from './session.ts'
import type { Session, SessionCodec } from './session.ts'

declare module 'fastify' {
  interface FastifyContextConfig {
    /** 路由对应的权限矩阵操作；每个路由都必须声明。 */
    operation?: Operation
  }
  interface FastifyRequest {
    identity: Identity
    /** 管理员的会话；访客为 null。 */
    session: Session | null
    clientIp: string
    /** 连接的对端是可信代理，可以读取 X-Forwarded-* 请求头。 */
    isFromTrustedProxy: boolean
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** 注册认证和授权需要的依赖。 */
export interface AuthDependencies {
  readonly config: Config
  readonly sessionCodec: SessionCodec
  /** 当前时间（毫秒）。 */
  readonly clock: () => number
}

/** 从配置取出改变权限矩阵单元格的开关。 */
export function getPermissionSettings(config: Config): PermissionSettings {
  return {
    allowSearch: config.visitor.allowSearch,
    allowArchive: config.visitor.allowArchive,
  }
}

/** 会话 cookie 是否带 `Secure`：配置打开 `server.allowHttpLogin` 时不带。 */
export function isCookieSecure(config: Config): boolean {
  return !config.server.allowHttpLogin
}

/**
 * 给会话 cookie 设置 Set-Cookie 响应头；“保持登录”的会话带 SESSION_TTL_MS 的过期时间，
 * 是否带 `Secure` 见 isCookieSecure。
 */
export function setSessionCookie(
  reply: FastifyReply,
  cookieValue: string,
  session: Session,
  config: Config,
): void {
  reply.header(
    'set-cookie',
    formatSessionCookie(
      cookieValue,
      isCookieSecure(config),
      session.isPersistent ? SESSION_TTL_MS : undefined,
    ),
  )
}

function isCsrfTokenValid(request: FastifyRequest, session: Session): boolean {
  const header = request.headers[CSRF_HEADER]
  if (typeof header !== 'string' || header.length !== session.csrfToken.length) {
    return false
  }
  return timingSafeEqual(Buffer.from(header), Buffer.from(session.csrfToken))
}

/**
 * 注册认证和授权：没有声明 `config.operation` 的路由在注册时抛错；每个请求先判断客户端 IP 和身份，
 * 再按权限矩阵检查操作和写操作的 CSRF token，都在解析请求体之前完成。会话签发超过 SESSION_RENEW_INTERVAL_MS 时续期。
 *
 * 拒绝时：访客无权执行操作返回 401 UNAUTHORIZED；管理员的写请求缺少或带错 CSRF token 返回 403 CSRF_REJECTED。
 * 未匹配任何路由的请求不检查。必须在注册路由之前调用。
 */
export function registerAuth(app: FastifyInstance, dependencies: AuthDependencies): void {
  const { config, sessionCodec, clock } = dependencies
  const clientIpResolver = new ClientIpResolver(config.server.trustedProxies)
  const settings = getPermissionSettings(config)

  app.decorateRequest('identity', 'visitor')
  app.decorateRequest('session', null)
  app.decorateRequest('clientIp', '')
  app.decorateRequest('isFromTrustedProxy', false)

  app.addHook('onRoute', (route) => {
    if (route.config?.operation === undefined) {
      throw new Error(`Route ${String(route.method)} ${route.url} does not declare an operation`)
    }
  })

  app.addHook('onRequest', async (request, reply) => {
    const forwardedFor = request.headers['x-forwarded-for']
    request.isFromTrustedProxy = clientIpResolver.isTrustedPeer(request.socket.remoteAddress)
    request.clientIp = clientIpResolver.resolve(
      request.socket.remoteAddress,
      Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor,
    )
    const nowMs = clock()
    const cookieValue = readCookie(request.headers.cookie, SESSION_COOKIE_NAME)
    const session =
      cookieValue === undefined || cookieValue === ''
        ? null
        : sessionCodec.decode(cookieValue, nowMs)
    request.session = session
    request.identity = session === null ? 'visitor' : 'admin'

    const operation = request.routeOptions.config.operation
    // 未匹配任何路由的请求由 404 处理函数响应，没有对应的操作。
    if (operation === undefined) {
      return
    }
    if (!isOperationAllowed(request.identity, operation, settings)) {
      throw new HttpError(401, 'UNAUTHORIZED')
    }
    if (
      session !== null &&
      !SAFE_METHODS.has(request.method) &&
      !isCsrfTokenValid(request, session)
    ) {
      throw new HttpError(403, 'CSRF_REJECTED')
    }
    if (session !== null && nowMs - session.issuedAtMs >= SESSION_RENEW_INTERVAL_MS) {
      const renewed = sessionCodec.renew(session, nowMs)
      setSessionCookie(reply, renewed.cookieValue, renewed.session, config)
    }
  })
}

/**
 * 检查当前请求能否在指定根目录上执行路由声明的操作。
 *
 * @throws HttpError 404 NOT_FOUND：根目录不存在或当前身份无权访问，两种情况的响应相同。
 */
export function assertRootAccess(request: FastifyRequest, config: Config, rootName: string): void {
  const root = config.roots.find((candidate) => candidate.name === rootName)
  const operation = request.routeOptions.config.operation
  if (
    root === undefined ||
    operation === undefined ||
    !canAccessRoot(request.identity, operation, root.isPublic, getPermissionSettings(config))
  ) {
    throw new HttpError(404, 'NOT_FOUND')
  }
}
