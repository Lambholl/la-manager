import type { FastifyInstance } from 'fastify'
import {
  TRASH_EMPTY_ROUTE,
  TRASH_PURGE_ROUTE,
  TRASH_RESTORE_ROUTE,
  TRASH_ROUTE,
  purgeRequestSchema,
  restoreRequestSchema,
  rootParamsSchema,
} from '@la-manager/shared'
import type { MoveCopyResponse, TrashResponse } from '@la-manager/shared'
import { assertRootAccess } from '../auth/auth-hooks.ts'
import type { Config } from '../config/schema.ts'
import { resolveConflictTarget } from '../files/conflicts.ts'
import { ensureDirectories } from '../files/directories.ts'
import { discardEntry } from '../files/discard.ts'
import type { Sandbox } from '../sandbox/sandbox.ts'
import { parseInput } from './parse-input.ts'

/** 回收站路由需要的依赖。 */
export interface TrashRouteDependencies {
  readonly config: Config
  readonly sandbox: Sandbox
  /** 当前时间（Unix 毫秒时间戳），记作被覆盖条目的删除时间。 */
  readonly clock: () => number
}

/** 注册回收站的列表、还原、彻底删除和清空的路由。回收站关闭时这些路由照常可用。 */
export function registerTrashRoutes(
  app: FastifyInstance,
  dependencies: TrashRouteDependencies,
): void {
  const { config, sandbox, clock } = dependencies

  app.get(
    TRASH_ROUTE,
    { config: { operation: 'manageTrash' } },
    async (request): Promise<TrashResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const items = await sandbox.listTrash(root)
      return {
        items: items.map(({ id, segments, deletedAtMs, entry }) => ({
          ...entry,
          id,
          path: segments.join('/'),
          deletedAtMs,
        })),
      }
    },
  )

  app.post(
    TRASH_RESTORE_ROUTE,
    { config: { operation: 'manageTrash' } },
    async (request): Promise<MoveCopyResponse> => {
      const { root } = parseInput(rootParamsSchema, request.params)
      assertRootAccess(request, config, root)
      const { id, onConflict } = parseInput(restoreRequestSchema, request.body)
      const item = await sandbox.getTrashItem(root, id)
      const parentSegments = item.segments.slice(0, -1)
      await ensureDirectories(sandbox, root, parentSegments)
      const target = await resolveConflictTarget(sandbox, {
        rootName: root,
        directoryPath: parentSegments.join('/'),
        name: item.entry.name,
        isDirectory: item.entry.kind === 'directory',
        onConflict,
        replace: (existing) =>
          discardEntry(sandbox, existing, {
            isTrashEnabled: config.trash.isEnabled,
            isPermanent: false,
            nowMs: clock(),
          }),
      })
      await sandbox.restoreFromTrash(root, id, target)
      const path = target.segments.join('/')
      return { path, entry: (await sandbox.resolveEntry(root, path)).entry }
    },
  )

  app.post(TRASH_PURGE_ROUTE, { config: { operation: 'manageTrash' } }, async (request, reply) => {
    const { root } = parseInput(rootParamsSchema, request.params)
    assertRootAccess(request, config, root)
    const { id } = parseInput(purgeRequestSchema, request.body)
    await sandbox.purgeTrashItem(root, id)
    return reply.code(204).send()
  })

  app.post(TRASH_EMPTY_ROUTE, { config: { operation: 'manageTrash' } }, async (request, reply) => {
    const { root } = parseInput(rootParamsSchema, request.params)
    assertRootAccess(request, config, root)
    await sandbox.emptyTrash(root)
    return reply.code(204).send()
  })
}
