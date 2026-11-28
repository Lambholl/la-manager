import {
  COPY_PATH,
  DELETE_ROUTE,
  ENTRIES_ROUTE,
  MOVE_PATH,
  RENAME_ROUTE,
  TRASH_EMPTY_ROUTE,
  TRASH_PURGE_ROUTE,
  TRASH_RESTORE_ROUTE,
  TRASH_ROUTE,
  entriesResponseSchema,
  entryResponseSchema,
  getRootRoutePath,
  moveCopyResponseSchema,
  trashResponseSchema,
} from '@la-manager/shared'
import type {
  ConflictPolicy,
  CreateEntryRequest,
  DeleteRequest,
  Entry,
  MoveCopyRequest,
  MoveCopyResponse,
  PurgeRequest,
  RenameRequest,
  RestoreRequest,
  TrashItem,
} from '@la-manager/shared'
import type { ApiClient } from './api-client.ts'

/** 一个根目录里的位置。 */
export interface EntryLocation {
  root: string
  /** 相对根目录的路径；空字符串表示根目录本身。 */
  path: string
}

/** 移动或复制。 */
export type TransferKind = 'move' | 'copy'

/**
 * 列出文件夹里的条目，不排序。
 *
 * @throws ApiError 文件夹不存在、不是文件夹或请求失败。
 */
export async function listEntries(
  client: ApiClient,
  folder: EntryLocation,
  signal?: AbortSignal,
): Promise<Entry[]> {
  const { entries } = await client.requestJson(
    'GET',
    getRootRoutePath(ENTRIES_ROUTE, folder.root),
    entriesResponseSchema,
    { query: { path: folder.path }, signal },
  )
  return entries
}

/**
 * 在 folder 里新建空文件或文件夹。
 *
 * @throws ApiError 已有同名条目（ALREADY_EXISTS）等。
 */
export async function createEntry(
  client: ApiClient,
  folder: EntryLocation,
  name: string,
  kind: CreateEntryRequest['kind'],
): Promise<void> {
  const body: CreateEntryRequest = { path: folder.path, name, kind }
  await client.requestJson(
    'POST',
    getRootRoutePath(ENTRIES_ROUTE, folder.root),
    entryResponseSchema,
    { body },
  )
}

/**
 * 把条目改名为 name，位置不变。
 *
 * @throws ApiError 已有同名条目（ALREADY_EXISTS）等。
 */
export async function renameEntry(
  client: ApiClient,
  entry: EntryLocation,
  name: string,
): Promise<void> {
  const body: RenameRequest = { path: entry.path, name }
  await client.requestJson(
    'POST',
    getRootRoutePath(RENAME_ROUTE, entry.root),
    entryResponseSchema,
    {
      body,
    },
  )
}

/**
 * 把条目移动或复制到 destination 文件夹里。
 *
 * @throws ApiError onConflict 为 fail 且有同名条目（ALREADY_EXISTS）、目标在源里面等。
 */
export async function transferEntry(
  client: ApiClient,
  kind: TransferKind,
  source: EntryLocation,
  destination: EntryLocation,
  onConflict: ConflictPolicy,
): Promise<void> {
  const body: MoveCopyRequest = { source, destination, onConflict }
  await client.requestJson(
    'POST',
    kind === 'move' ? MOVE_PATH : COPY_PATH,
    moveCopyResponseSchema,
    {
      body,
    },
  )
}

/**
 * 删除条目。回收站开启且 isPermanent 为 false 时移入回收站，否则彻底删除。
 *
 * @throws ApiError 条目与回收站不在同一个文件系统（CROSS_DEVICE）、含被排除的内容等。
 */
export async function deleteEntry(
  client: ApiClient,
  entry: EntryLocation,
  isPermanent: boolean,
): Promise<void> {
  const body: DeleteRequest = { path: entry.path, isPermanent }
  await client.requestEmpty('POST', getRootRoutePath(DELETE_ROUTE, entry.root), { body })
}

/**
 * 列出根目录回收站里的项，不排序。
 *
 * @throws ApiError 请求失败。
 */
export async function listTrash(
  client: ApiClient,
  root: string,
  signal?: AbortSignal,
): Promise<TrashItem[]> {
  const { items } = await client.requestJson(
    'GET',
    getRootRoutePath(TRASH_ROUTE, root),
    trashResponseSchema,
    { signal },
  )
  return items
}

/**
 * 把回收站里的一项还原到原路径，原文件夹不存在时逐级新建。
 *
 * @throws ApiError onConflict 为 fail 且原路径已被占用（ALREADY_EXISTS）等。
 */
export async function restoreTrashItem(
  client: ApiClient,
  root: string,
  id: string,
  onConflict: ConflictPolicy,
): Promise<MoveCopyResponse> {
  const body: RestoreRequest = { id, onConflict }
  return client.requestJson(
    'POST',
    getRootRoutePath(TRASH_RESTORE_ROUTE, root),
    moveCopyResponseSchema,
    { body },
  )
}

/**
 * 彻底删除回收站里的一项。
 *
 * @throws ApiError 没有这一项等。
 */
export async function purgeTrashItem(client: ApiClient, root: string, id: string): Promise<void> {
  const body: PurgeRequest = { id }
  await client.requestEmpty('POST', getRootRoutePath(TRASH_PURGE_ROUTE, root), { body })
}

/**
 * 彻底删除根目录回收站里的全部项。
 *
 * @throws ApiError 有一项含被排除的内容（CONTAINS_EXCLUDED，这时什么都不删）等。
 */
export async function emptyTrash(client: ApiClient, root: string): Promise<void> {
  await client.requestEmpty('POST', getRootRoutePath(TRASH_EMPTY_ROUTE, root))
}
