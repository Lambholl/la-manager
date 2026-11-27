import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  COPY_PATH,
  ENTRIES_ROUTE,
  MOVE_PATH,
  RENAME_ROUTE,
  createEntryRequestSchema,
  moveCopyRequestSchema,
  renameRequestSchema,
  rootParamsSchema,
} from '@la-manager/shared'
import type { EntryResponse, MoveCopyResponse } from '@la-manager/shared'
import { assertRootAccess } from '../auth/auth-hooks.ts'
import type { Config } from '../config/schema.ts'
import { findAvailableTarget } from '../files/names.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'
import { parseInput } from './parse-input.ts'

/** 文件操作路由需要的依赖。 */
export interface FileOperationRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
}

/** 注册新建、改名、移动和复制的路由。 */
export function registerFileOperationRoutes(
  app: FastifyInstance,
  dependencies: FileOperationRouteDependencies,
): void {
  const { config, sandbox } = dependencies

  async function describe(rootName: string, segments: readonly string[]) {
    return (await sandbox.resolveEntry(rootName, segments.join('/'))).entry
  }

  async function moveOrCopy(request: FastifyRequest, isCopy: boolean): Promise<MoveCopyResponse> {
    const { source, destination, onConflict } = parseInput(moveCopyRequestSchema, request.body)
    assertRootAccess(request, config, source.root)
    assertRootAccess(request, config, destination.root)
    const resolved = await sandbox.resolveEntry(source.root, source.path)
    const { name, kind } = resolved.entry
    const isDirectory = kind === 'directory'
    const target =
      onConflict === 'rename'
        ? await findAvailableTarget(sandbox, destination.root, destination.path, name, isDirectory)
        : await sandbox.resolveCreateTarget(destination.root, destination.path, name, isDirectory)
    await (isCopy ? sandbox.copy(resolved, target) : sandbox.move(resolved, target))
    return {
      path: target.segments.join('/'),
      entry: await describe(destination.root, target.segments),
    }
  }

  app.post(
    ENTRIES_ROUTE,
    { config: { operation: 'write' } },
    async (request, reply): Promise<EntryResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path, name, kind } = parseInput(createEntryRequestSchema, request.body)
      const target = await sandbox.resolveCreateTarget(root, path, name, kind === 'directory')
      await (kind === 'directory' ? sandbox.createDirectory(target) : sandbox.createFile(target))
      reply.code(201)
      return { entry: await describe(root, target.segments) }
    },
  )

  app.post(
    RENAME_ROUTE,
    { config: { operation: 'write' } },
    async (request): Promise<EntryResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { path, name } = parseInput(renameRequestSchema, request.body)
      const source = await sandbox.resolveEntry(root, path)
      const target = await sandbox.resolveCreateTarget(
        root,
        source.segments.slice(0, -1).join('/'),
        name,
        source.entry.kind === 'directory',
      )
      await sandbox.move(source, target)
      return { entry: await describe(root, target.segments) }
    },
  )

  app.post(MOVE_PATH, { config: { operation: 'write' } }, (request) => moveOrCopy(request, false))
  app.post(COPY_PATH, { config: { operation: 'write' } }, (request) => moveOrCopy(request, true))
}
