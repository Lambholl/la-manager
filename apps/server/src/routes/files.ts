import type { FastifyInstance } from 'fastify'
import {
  ENTRIES_ROUTE,
  ROOTS_PATH,
  SEARCH_ROUTE,
  canAccessRoot,
  entriesQuerySchema,
  rootParamsSchema,
  searchQuerySchema,
} from '@la-manager/shared'
import type { EntriesResponse, RootsResponse, SearchResponse } from '@la-manager/shared'
import type { z } from 'zod'
import { assertRootAccess, getPermissionSettings } from '../auth/auth-hooks.ts'
import type { Config } from '../config/schema.ts'
import { HttpError } from '../http-error.ts'
import { RequestLimiter } from '../request-limiter.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'

/** 一次搜索最多返回的结果数，超出时响应标记 isTruncated。 */
export const SEARCH_RESULT_LIMIT = 1000
/** 访客在 VISITOR_SEARCH_WINDOW_MS 内最多搜索的次数，按 IP 计。 */
export const VISITOR_SEARCH_LIMIT = 10
/** 见 VISITOR_SEARCH_LIMIT。 */
export const VISITOR_SEARCH_WINDOW_MS = 60 * 1000

/** 文件浏览路由需要的依赖。 */
export interface FileRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
  readonly clock: () => number
}

function parseInput<TSchema extends z.ZodType>(schema: TSchema, input: unknown): z.infer<TSchema> {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new HttpError(400, 'INVALID_REQUEST')
  }
  return result.data
}

/** 注册根目录列表、列目录和搜索的路由。 */
export function registerFileRoutes(
  app: FastifyInstance,
  dependencies: FileRouteDependencies,
): void {
  const { config, sandbox, clock } = dependencies
  const settings = getPermissionSettings(config)
  const visitorSearchLimiter = new RequestLimiter(VISITOR_SEARCH_LIMIT, VISITOR_SEARCH_WINDOW_MS)

  app.get(ROOTS_PATH, { config: { operation: 'browse' } }, (request): RootsResponse => ({
    roots: config.roots
      .filter((root) => canAccessRoot(request.identity, 'browse', root.isPublic, settings))
      .map((root) => ({ name: root.name, isPublic: root.isPublic })),
  }))

  app.get(
    ENTRIES_ROUTE,
    { config: { operation: 'browse' } },
    async (request): Promise<EntriesResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path } = parseInput(entriesQuerySchema, request.query)
      const directory = await sandbox.resolveDirectory(root, path)
      return { entries: await sandbox.list(directory) }
    },
  )

  app.get(
    SEARCH_ROUTE,
    { config: { operation: 'search' } },
    async (request, reply): Promise<SearchResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path, query } = parseInput(searchQuerySchema, request.query)
      if (request.identity === 'visitor') {
        const check = visitorSearchLimiter.take(request.clientIp, clock())
        if (!check.isAllowed) {
          throw new HttpError(429, 'RATE_LIMITED', Math.ceil(check.retryAfterMs / 1000))
        }
      }
      const directory = await sandbox.resolveDirectory(root, path)
      // 客户端断开后停止遍历；响应正常发完时也会触发，此时遍历已经结束。
      const controller = new AbortController()
      reply.raw.once('close', () => controller.abort())
      const needle = query.toLowerCase()
      const results: SearchResponse['results'] = []
      for await (const { segments, ...entry } of sandbox.walk(directory, controller.signal)) {
        if (!entry.name.toLowerCase().includes(needle)) {
          continue
        }
        if (results.length === SEARCH_RESULT_LIMIT) {
          return { results, isTruncated: true }
        }
        results.push({ ...entry, path: segments.join('/') })
      }
      return { results, isTruncated: false }
    },
  )
}
