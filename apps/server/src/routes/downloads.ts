import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  DIRECT_LINK_PREFIX,
  DOWNLOAD_LINKS_PATH,
  DOWNLOAD_LINK_PREFIX,
  DOWNLOAD_QUERY_PARAM,
  REVOKE_DOWNLOAD_LINKS_PATH,
  downloadLinksRequestSchema,
  getDirectLinkPath,
  getDownloadLinkPath,
} from '@la-manager/shared'
import type { DownloadLinksResponse } from '@la-manager/shared'
import { z } from 'zod'
import { assertRootAccess } from '../auth/auth-hooks.ts'
import type { DownloadLinkSigner } from '../auth/download-links.ts'
import type { Config } from '../config/schema.ts'
import { HttpError } from '../http-error.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'
import { sendFile } from './file-response.ts'
import { parseInput } from './parse-input.ts'

/** 一次最多生成的下载链接数，超出时响应标记 isTruncated。 */
export const DOWNLOAD_LINK_LIMIT = 10000

const HOUR_MS = 60 * 60 * 1000

// 用通配参数：命名参数受 Fastify 的 maxParamLength 限制，token 和深层路径会超出。
const wildcardParamsSchema = z.object({ '*': z.string() })
const directLinkQuerySchema = z.object({ [DOWNLOAD_QUERY_PARAM]: z.string().optional() })
// HEAD 和 GET 一起注册：Fastify 自动生成的 HEAD 路由会把没有响应体时的 Content-Length 改成 0。
const FILE_METHODS = ['GET', 'HEAD']

/** 下载路由需要的依赖。 */
export interface DownloadRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
  readonly clock: () => number
  readonly signer: DownloadLinkSigner
  /** 生成并保存新的签名密钥，返回新密钥。 */
  readonly rotateKey: () => Promise<Buffer>
}

/**
 * 生成完整地址用的协议和主机：配置了 `server.publicUrl` 时用它；否则用 Host 请求头，
 * 来自可信代理的请求按 X-Forwarded-Proto 决定是否为 https。
 */
function getBaseUrl(request: FastifyRequest, config: Config): string {
  if (config.server.publicUrl !== undefined) {
    return config.server.publicUrl.replace(/\/+$/, '')
  }
  const forwardedProto = request.isFromTrustedProxy
    ? String(request.headers['x-forwarded-proto'] ?? '')
        .split(',')[0]
        ?.trim()
    : undefined
  return `${forwardedProto === 'https' ? 'https' : 'http'}://${request.headers.host ?? 'localhost'}`
}

/** 注册直链、签名下载链接，以及生成和作废签名下载链接的路由。 */
export function registerDownloadRoutes(
  app: FastifyInstance,
  dependencies: DownloadRouteDependencies,
): void {
  const { config, sandbox, clock, signer, rotateKey } = dependencies

  app.route({
    method: FILE_METHODS,
    url: `${DIRECT_LINK_PREFIX}*`,
    config: { operation: 'browse' },
    handler: async (request, reply) => {
      const wildcard = parseInput(wildcardParamsSchema, request.params)['*']
      const [rootName = '', ...segments] = wildcard.split('/')
      assertRootAccess(request, config, rootName)
      const query = parseInput(directLinkQuerySchema, request.query)
      const file = await sandbox.resolve(rootName, segments.join('/'))
      return sendFile(request, reply, sandbox, file, {
        isAttachment: query[DOWNLOAD_QUERY_PARAM] !== undefined,
      })
    },
  })

  app.route({
    method: FILE_METHODS,
    url: `${DOWNLOAD_LINK_PREFIX}*`,
    config: { operation: 'useDownloadLink' },
    handler: async (request, reply) => {
      // 第二段是给下载器命名用的文件名，不参与校验。
      const [token = ''] = parseInput(wildcardParamsSchema, request.params)['*'].split('/')
      const target = signer.verify(token, clock())
      if (target === null) {
        throw new HttpError(403, 'INVALID_DOWNLOAD_LINK')
      }
      const file = await sandbox.resolve(target.rootName, target.path)
      return sendFile(request, reply, sandbox, file, { isAttachment: true })
    },
  })

  app.post(
    DOWNLOAD_LINKS_PATH,
    { config: { operation: 'createDownloadLinks' } },
    async (request): Promise<DownloadLinksResponse> => {
      const { root, paths } = parseInput(downloadLinksRequestSchema, request.body)
      assertRootAccess(request, config, root)
      const isPublic = config.roots.some(
        (candidate) => candidate.name === root && candidate.isPublic,
      )
      const baseUrl = getBaseUrl(request, config)
      const expiresAtMs = clock() + config.downloadLinks.ttlHours * HOUR_MS
      const urls: string[] = []
      const toUrl = (segments: readonly string[]): string => {
        const path = segments.join('/')
        return (
          baseUrl +
          (isPublic
            ? getDirectLinkPath(root, path)
            : getDownloadLinkPath(
                signer.sign({ rootName: root, path, expiresAtMs }),
                segments.at(-1) ?? '',
              ))
        )
      }
      for (const path of paths) {
        const resolved = await sandbox.resolve(root, path)
        const files = resolved.isDirectory
          ? sandbox.walk(resolved)
          : [{ kind: 'file', segments: resolved.segments }]
        for await (const entry of files) {
          if (entry.kind !== 'file') {
            continue
          }
          if (urls.length === DOWNLOAD_LINK_LIMIT) {
            return { urls, isTruncated: true }
          }
          urls.push(toUrl(entry.segments))
        }
      }
      return { urls, isTruncated: false }
    },
  )

  app.post(
    REVOKE_DOWNLOAD_LINKS_PATH,
    { config: { operation: 'revokeDownloadLinks' } },
    async (_request, reply) => {
      signer.setKey(await rotateKey())
      return reply.code(204).send()
    },
  )
}
