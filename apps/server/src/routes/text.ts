import type { FastifyInstance } from 'fastify'
import {
  TEXT_ROUTE,
  rootParamsSchema,
  saveTextRequestSchema,
  textQuerySchema,
} from '@la-manager/shared'
import type { SaveTextResponse, TextResponse } from '@la-manager/shared'
import { assertRootAccess } from '../auth/auth-hooks.ts'
import type { Config } from '../config/schema.ts'
import { decodeText, getContentVersion } from '../files/text.ts'
import { HttpError } from '../http-error.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'
import { parseInput } from './parse-input.ts'

const BYTES_PER_MIB = 1024 * 1024
// JSON 转义最多把一个字节写成 6 个字符（`\u0000`），另留出路径和版本标识的长度。
const JSON_ESCAPE_FACTOR = 6
const SAVE_BODY_OVERHEAD_BYTES = 64 * 1024

/** 文本编辑路由需要的依赖。 */
export interface TextRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
}

/** 注册读取和保存文本文件的路由。文件大小上限为配置的 `editor.maxFileSizeMiB`。 */
export function registerTextRoutes(
  app: FastifyInstance,
  dependencies: TextRouteDependencies,
): void {
  const { config, sandbox } = dependencies
  const maxBytes = config.editor.maxFileSizeMiB * BYTES_PER_MIB

  app.get(
    TEXT_ROUTE,
    { config: { operation: 'browse' } },
    async (request): Promise<TextResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path } = parseInput(textQuerySchema, request.query)
      const data = await sandbox.readFile(await sandbox.resolve(root, path), maxBytes)
      const content = decodeText(data)
      if (content === null) {
        throw new HttpError(415, 'NOT_TEXT')
      }
      return { content, version: getContentVersion(data) }
    },
  )

  app.put(
    TEXT_ROUTE,
    {
      config: { operation: 'write' },
      bodyLimit: maxBytes * JSON_ESCAPE_FACTOR + SAVE_BODY_OVERHEAD_BYTES,
    },
    async (request): Promise<SaveTextResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path, content, version } = parseInput(saveTextRequestSchema, request.body)
      const data = Buffer.from(content, 'utf8')
      if (data.length > maxBytes) {
        throw new HttpError(413, 'FILE_TOO_LARGE')
      }
      const file = await sandbox.resolve(root, path)
      // 比较和写入之间文件被外部修改时，外部的修改会被这次保存覆盖。
      if (getContentVersion(await sandbox.readFile(file, maxBytes)) !== version) {
        throw new HttpError(409, 'FILE_MODIFIED')
      }
      await sandbox.writeFile(file, data)
      return { version: getContentVersion(data) }
    },
  )
}
