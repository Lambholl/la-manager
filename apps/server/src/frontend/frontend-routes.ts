import { access } from 'node:fs/promises'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { parseInput } from '../routes/parse-input.ts'

const INDEX_FILE = 'index.html'
/** 构建产物里文件名带内容哈希的资源，内容不变时文件名也不变，可以长期缓存。 */
const ASSETS_DIRECTORY = 'assets'
const ASSETS_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000
// 这些前缀下是接口、文件链接和资源，找不到时返回 JSON 404，不回退到 index.html。
const NON_PAGE_PREFIXES = ['/api/', '/f/', '/dl/', `/${ASSETS_DIRECTORY}/`]
const wildcardParamsSchema = z.object({ '*': z.string() })

/** 前端构建产物的目录里是否有 index.html。 */
export async function hasWebFiles(directory: string): Promise<boolean> {
  try {
    await access(join(directory, INDEX_FILE))
    return true
  } catch {
    return false
  }
}

/** 注册 `/assets/` 下的前端资源；页面地址由 sendIndexPage 回退到 index.html。 */
export function registerWebRoutes(app: FastifyInstance, webDirectory: string): void {
  app.register(fastifyStatic, { root: webDirectory, serve: false })
  app.get(`/${ASSETS_DIRECTORY}/*`, { config: { operation: 'session' } }, (request, reply) =>
    reply.sendFile(
      parseInput(wildcardParamsSchema, request.params)['*'],
      join(webDirectory, ASSETS_DIRECTORY),
      {
        maxAge: ASSETS_MAX_AGE_MS,
        immutable: true,
      },
    ),
  )
}

/** 请求是否是前端页面的地址：GET 或 HEAD，且不在接口、文件链接和资源的前缀下。 */
export function isPageRequest(request: FastifyRequest): boolean {
  const path = request.url.split('?')[0] ?? ''
  return (
    (request.method === 'GET' || request.method === 'HEAD') &&
    !NON_PAGE_PREFIXES.some((prefix) => path.startsWith(prefix))
  )
}

/** 发送 index.html，由前端按地址显示对应的页面；每次都向服务器确认是否有新版本。 */
export function sendIndexPage(reply: FastifyReply, webDirectory: string): FastifyReply {
  return reply
    .header('cache-control', 'no-cache')
    .sendFile(INDEX_FILE, webDirectory, { cacheControl: false })
}
