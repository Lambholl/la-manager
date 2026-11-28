import { randomBytes } from 'node:crypto'
import Fastify from 'fastify'
import type { FastifyError, FastifyInstance } from 'fastify'
import { DOWNLOAD_LINK_PREFIX, HEALTH_PATH } from '@la-manager/shared'
import type { ErrorResponse, HealthResponse } from '@la-manager/shared'
import { registerAuth } from './auth/auth-hooks.ts'
import { DownloadLinkSigner } from './auth/download-links.ts'
import { LoginLimiter } from './auth/login-limiter.ts'
import { SessionCodec } from './auth/session.ts'
import type { Config } from './config/schema.ts'
import { KEY_LENGTH } from './data-dir/keys.ts'
import { HttpError, fromFileSystemError, fromSandboxError } from './http-error.ts'
import { registerArchiveRoutes } from './routes/archive.ts'
import { registerDownloadRoutes } from './routes/downloads.ts'
import { registerFileOperationRoutes } from './routes/file-operations.ts'
import { registerFileRoutes } from './routes/files.ts'
import { registerSessionRoutes } from './routes/session.ts'
import { registerTextRoutes } from './routes/text.ts'
import { registerTrashRoutes } from './routes/trash.ts'
import { registerUploadRoutes } from './routes/uploads.ts'
import { SandboxError } from './sandbox/errors.ts'
import type { Sandbox } from './sandbox/sandbox.ts'
import { isPageRequest, registerWebRoutes, sendIndexPage } from './frontend/frontend-routes.ts'

/** createApp 的运行依赖。 */
export interface AppOptions {
  /** 会话 cookie 的 32 字节密钥。 */
  readonly sessionKey: Buffer
  /** 签名下载链接的 32 字节密钥。 */
  readonly downloadLinkKey: Buffer
  /** 作废全部下载链接时保存新生成的密钥；默认不保存，新密钥只在本进程内有效。 */
  readonly saveDownloadLinkKey?: (key: Buffer) => Promise<void>
  /** 按同一份配置创建的路径沙箱。 */
  readonly sandbox: Sandbox
  /** 当前时间（Unix 毫秒时间戳）；默认 Date.now。 */
  readonly clock?: () => number
  /** 写一行认证日志；默认写到标准错误。 */
  readonly writeAuthLog?: (line: string) => void
  /** 是否输出 Fastify 的请求日志；默认输出。 */
  readonly isRequestLogEnabled?: boolean
  /** 前端构建产物的目录，须含 index.html；不写时只提供接口和文件链接。 */
  readonly webDirectory?: string
}

const ROBOTS_PATH = '/robots.txt'

function formatRobotsTxt(allowIndexing: boolean): string {
  return allowIndexing
    ? `User-agent: *\nDisallow: /api/\nDisallow: ${DOWNLOAD_LINK_PREFIX}\n`
    : 'User-agent: *\nDisallow: /\n'
}

/** 按配置创建 Fastify 实例并注册认证和路由；监听和关闭由调用方负责。 */
export function createApp(config: Config, options: AppOptions): FastifyInstance {
  const clock = options.clock ?? Date.now
  const writeAuthLog =
    options.writeAuthLog ?? ((line: string) => void process.stderr.write(`${line}\n`))
  const sessionCodec = new SessionCodec(options.sessionKey, config.auth.passwordHash)
  const app = Fastify({ logger: options.isRequestLogEnabled ?? true })

  app.setErrorHandler((caught: FastifyError | SandboxError, request, reply) => {
    const error =
      caught instanceof SandboxError
        ? fromSandboxError(caught)
        : (fromFileSystemError(caught) ?? caught)
    if (error instanceof HttpError) {
      if (error.retryAfterSeconds !== undefined) {
        reply.header('retry-after', String(error.retryAfterSeconds))
      }
      const body: ErrorResponse = { code: error.code, retryAfterSeconds: error.retryAfterSeconds }
      return reply.code(error.statusCode).send(body)
    }
    // 客户端在发送请求体途中断开（如取消上传）：响应没有人接收，也不是服务端的错误，不写日志。
    if ((caught as NodeJS.ErrnoException).code === 'ECONNRESET' && request.raw.readableAborted) {
      return reply.code(400).send({ code: 'INVALID_REQUEST' } satisfies ErrorResponse)
    }
    // Fastify 自己产生的 4xx（请求体不是合法 JSON、Content-Type 不支持等）都是请求本身的问题。
    if (error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ code: 'INVALID_REQUEST' } satisfies ErrorResponse)
    }
    request.log.error(error)
    return reply.code(500).send({ code: 'INTERNAL_ERROR' } satisfies ErrorResponse)
  })
  const { webDirectory } = options
  app.setNotFoundHandler((request, reply) =>
    // 前端的页面地址（如 /browse/files/docs）没有对应的路由，返回 index.html 由前端处理。
    webDirectory !== undefined && isPageRequest(request)
      ? sendIndexPage(reply, webDirectory)
      : reply.code(404).send({ code: 'NOT_FOUND' } satisfies ErrorResponse),
  )

  if (!config.visitor.allowIndexing) {
    app.addHook('onSend', async (_request, reply) => {
      reply.header('x-robots-tag', 'noindex')
    })
  }
  registerAuth(app, { config, sessionCodec, clock })
  app.get(HEALTH_PATH, { config: { operation: 'session' } }, (): HealthResponse => ({
    status: 'ok',
  }))
  app.get(ROBOTS_PATH, { config: { operation: 'session' } }, (_request, reply) =>
    reply.type('text/plain; charset=utf-8').send(formatRobotsTxt(config.visitor.allowIndexing)),
  )
  registerSessionRoutes(app, {
    config,
    sessionCodec,
    loginLimiter: new LoginLimiter(),
    clock,
    writeAuthLog,
  })
  registerFileRoutes(app, { config, sandbox: options.sandbox, clock })
  registerFileOperationRoutes(app, { config, sandbox: options.sandbox, clock })
  registerTextRoutes(app, { config, sandbox: options.sandbox })
  registerTrashRoutes(app, { config, sandbox: options.sandbox, clock })
  registerUploadRoutes(app, { config, sandbox: options.sandbox, clock })
  registerArchiveRoutes(app, { config, sandbox: options.sandbox, clock })
  const saveDownloadLinkKey = options.saveDownloadLinkKey ?? (async () => {})
  registerDownloadRoutes(app, {
    config,
    sandbox: options.sandbox,
    clock,
    signer: new DownloadLinkSigner(options.downloadLinkKey, config.auth.passwordHash),
    rotateKey: async () => {
      const key = randomBytes(KEY_LENGTH)
      await saveDownloadLinkKey(key)
      return key
    },
  })
  if (webDirectory !== undefined) {
    registerWebRoutes(app, webDirectory)
  }
  return app
}
