import { z } from 'zod'
import { entrySchema } from './files.ts'

/** 改名的路由模式，`:root` 为根目录名。新建条目用 POST 到 ENTRIES_ROUTE。 */
export const RENAME_ROUTE = '/api/roots/:root/rename'
/** 移动条目，源和目标可以在不同的根目录。 */
export const MOVE_PATH = '/api/move'
/** 复制条目，源和目标可以在不同的根目录。 */
export const COPY_PATH = '/api/copy'

/** 改名的地址。 */
export function getRenamePath(rootName: string): string {
  return RENAME_ROUTE.replace(':root', encodeURIComponent(rootName))
}

/** 新建条目请求体的 schema。 */
export const createEntryRequestSchema = z.object({
  /** 父文件夹相对根目录的路径；空字符串表示根目录本身。 */
  path: z.string().default(''),
  /** 新条目的名称，一个路径段。 */
  name: z.string(),
  kind: z.enum(['file', 'directory']),
})

/** 新建条目的请求体。 */
export type CreateEntryRequest = z.infer<typeof createEntryRequestSchema>

/** 改名请求体的 schema。 */
export const renameRequestSchema = z.object({
  /** 条目相对根目录的路径。 */
  path: z.string(),
  /** 新名称，一个路径段。 */
  name: z.string(),
})

/** 改名的请求体。 */
export type RenameRequest = z.infer<typeof renameRequestSchema>

/** 新建和改名响应的 schema：条目现在的信息。 */
export const entryResponseSchema = z.object({ entry: entrySchema })

/** 新建和改名的响应。 */
export type EntryResponse = z.infer<typeof entryResponseSchema>

const locationSchema = z.object({
  root: z.string(),
  /** 相对根目录的路径。 */
  path: z.string(),
})

/** 移动和复制请求体的 schema。 */
export const moveCopyRequestSchema = z.object({
  /** 被移动或复制的条目。 */
  source: locationSchema,
  /** 目标文件夹。 */
  destination: locationSchema,
  /**
   * 目标文件夹里已有同名条目时：fail 返回 409 ALREADY_EXISTS；
   * rename 改用第一个空闲的加编号名称，如 `report (1).txt`。
   */
  onConflict: z.enum(['fail', 'rename']).default('fail'),
})

/** 移动和复制的请求体。 */
export type MoveCopyRequest = z.infer<typeof moveCopyRequestSchema>

/** 移动和复制响应的 schema。 */
export const moveCopyResponseSchema = z.object({
  /** 新条目相对目标根目录的路径。 */
  path: z.string(),
  entry: entrySchema,
})

/** 移动和复制的响应。 */
export type MoveCopyResponse = z.infer<typeof moveCopyResponseSchema>
