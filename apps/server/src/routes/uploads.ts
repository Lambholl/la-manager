import { Readable } from 'node:stream'
import type { FastifyInstance } from 'fastify'
import {
  UPLOADS_ROUTE,
  UPLOAD_CONTENT_TYPE,
  UPLOAD_ROUTE,
  rootParamsSchema,
  startUploadRequestSchema,
  uploadChunkQuerySchema,
  uploadParamsSchema,
} from '@la-manager/shared'
import type { StartUploadResponse, UploadChunkResponse } from '@la-manager/shared'
import { assertRootAccess } from '../auth/auth-hooks.ts'
import type { Config } from '../config/schema.ts'
import { UPLOAD_IDLE_TIMEOUT_MS, UploadManager } from '../files/uploads.ts'
import { HttpError } from '../http-error.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'
import { parseInput } from './parse-input.ts'

const BYTES_PER_MIB = 1024 * 1024
const IDLE_CHECK_INTERVAL_MS = UPLOAD_IDLE_TIMEOUT_MS / 6

/** 上传路由需要的依赖。 */
export interface UploadRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
  /** 当前时间（Unix 毫秒时间戳），用于判断上传是否闲置，也记作被覆盖条目的删除时间。 */
  readonly clock: () => number
}

/**
 * 注册开始上传、发送内容和取消上传的路由。文件大小上限为配置的 `upload.maxFileSizeMiB`，
 * 每块内容的上限为 `upload.chunkSizeMiB`。应用关闭时丢弃进行中的上传。
 */
export function registerUploadRoutes(
  app: FastifyInstance,
  dependencies: UploadRouteDependencies,
): void {
  const { config, sandbox, clock } = dependencies
  const { maxFileSizeMiB, chunkSizeMiB } = config.upload
  const chunkBytes = Math.floor(chunkSizeMiB * BYTES_PER_MIB)
  const manager = new UploadManager(sandbox, {
    isTrashEnabled: config.trash.isEnabled,
    maxFileBytes: maxFileSizeMiB === undefined ? undefined : maxFileSizeMiB * BYTES_PER_MIB,
    chunkBytes,
    clock,
  })

  // 不再发送内容的上传在下一次开始上传时也会被丢弃，定时检查让临时文件不必等到那时。
  const idleCheck = setInterval(() => {
    manager.discardIdle().catch((error: unknown) => app.log.error(error))
  }, IDLE_CHECK_INTERVAL_MS)
  idleCheck.unref()
  app.addHook('onClose', async () => {
    clearInterval(idleCheck)
    await manager.discardAll()
  })

  // 请求体不经缓存，以流的形式交给路由写进文件。
  app.addContentTypeParser(UPLOAD_CONTENT_TYPE, (_request, payload, done) => {
    done(null, payload)
  })

  app.post(
    UPLOADS_ROUTE,
    { config: { operation: 'write' } },
    async (request, reply): Promise<StartUploadResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const body = parseInput(startUploadRequestSchema, request.body)
      const id = await manager.start({ rootName: root, ...body })
      reply.code(201)
      return { id, chunkSizeBytes: chunkBytes }
    },
  )

  app.put(
    UPLOAD_ROUTE,
    { config: { operation: 'write' } },
    async (request): Promise<UploadChunkResponse> => {
      const { id } = parseInput(uploadParamsSchema, request.params)
      const { offset } = parseInput(uploadChunkQuerySchema, request.query)
      if (!(request.body instanceof Readable)) {
        throw new HttpError(400, 'INVALID_REQUEST')
      }
      return manager.writeChunk(id, offset, request.body)
    },
  )

  app.delete(UPLOAD_ROUTE, { config: { operation: 'write' } }, async (request, reply) => {
    const { id } = parseInput(uploadParamsSchema, request.params)
    await manager.cancel(id)
    return reply.code(204).send()
  })
}
