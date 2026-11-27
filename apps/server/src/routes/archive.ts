import { Readable } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import { ARCHIVE_ROUTE, archiveQuerySchema, rootParamsSchema } from '@la-manager/shared'
import { assertRootAccess } from '../auth/auth-hooks.ts'
import type { Config } from '../config/schema.ts'
import { listArchiveEntries } from '../files/archive.ts'
import type { ArchiveItem } from '../files/archive.ts'
import { formatContentDisposition } from '../files/content-disposition.ts'
import { writeZip } from '../files/zip.ts'
import { HttpError } from '../http-error.ts'
import { RequestLimiter } from '../request-limiter.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'
import { parseInput } from './parse-input.ts'

/** 访客在 VISITOR_ARCHIVE_WINDOW_MS 内最多打包下载的次数，按 IP 计。 */
export const VISITOR_ARCHIVE_LIMIT = 5
/** 见 VISITOR_ARCHIVE_LIMIT。 */
export const VISITOR_ARCHIVE_WINDOW_MS = 60 * 1000

/** 打包下载路由需要的依赖。 */
export interface ArchiveRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
  /** 当前时间（Unix 毫秒时间戳），用于访客限频，也记作根目录本身在归档里的修改时间。 */
  readonly clock: () => number
}

/**
 * 注册打包下载的路由。归档文件名为选中的那一项的名称，选中多项时为所在文件夹的名称（根目录本身为根目录名），
 * 加上 `.zip`。
 */
export function registerArchiveRoutes(
  app: FastifyInstance,
  dependencies: ArchiveRouteDependencies,
): void {
  const { config, sandbox, clock } = dependencies
  const visitorLimiter = new RequestLimiter(VISITOR_ARCHIVE_LIMIT, VISITOR_ARCHIVE_WINDOW_MS)

  app.get(
    ARCHIVE_ROUTE,
    // 自动生成的 HEAD 路由会执行同一个处理函数，把整个文件夹读一遍再丢掉。
    { config: { operation: 'archive' }, exposeHeadRoute: false },
    async (request, reply) => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path, names } = parseInput(archiveQuerySchema, request.query)
      if (request.identity === 'visitor') {
        const check = visitorLimiter.take(request.clientIp, clock())
        if (!check.isAllowed) {
          throw new HttpError(429, 'RATE_LIMITED', Math.ceil(check.retryAfterMs / 1000))
        }
      }
      const directory = await sandbox.resolveDirectory(root, path)
      const directoryName = directory.segments.at(-1) ?? root
      const items: ArchiveItem[] = []
      if (names === undefined) {
        items.push({
          resolved: directory,
          name: directoryName,
          modifiedAtMs:
            directory.segments.length === 0
              ? clock()
              : (await sandbox.resolveEntry(root, path)).entry.modifiedAtMs,
        })
      } else {
        // 选中的条目在开始发送之前逐个检查，不存在或被排除时整个请求返回 404。
        for (const name of new Set(names)) {
          const itemPath = [...directory.segments, name].join('/')
          const { entry } = await sandbox.resolveEntry(root, itemPath)
          items.push({
            resolved: await sandbox.resolve(root, itemPath),
            name,
            modifiedAtMs: entry.modifiedAtMs,
          })
        }
      }
      const archiveName = `${items.length === 1 ? (items[0]?.name ?? directoryName) : directoryName}.zip`
      return reply
        .type('application/zip')
        .header('content-disposition', formatContentDisposition('attachment', archiveName))
        .header('cache-control', 'no-store')
        .header('x-content-type-options', 'nosniff')
        .send(Readable.from(writeZip(listArchiveEntries(sandbox, items))))
    },
  )
}
