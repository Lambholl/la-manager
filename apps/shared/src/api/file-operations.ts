import { z } from 'zod'
import { entrySchema } from './files.ts'

/** 改名的路由模式，`:root` 为根目录名。新建条目用 POST 到 ENTRIES_ROUTE。 */
export const RENAME_ROUTE = '/api/roots/:root/rename'
/** 删除的路由模式，`:root` 为根目录名。 */
export const DELETE_ROUTE = '/api/roots/:root/delete'
/** 移动条目，源和目标可以在不同的根目录。 */
export const MOVE_PATH = '/api/move'
/** 复制条目，源和目标可以在不同的根目录。 */
export const COPY_PATH = '/api/copy'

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

/** 删除请求体的 schema。 */
export const deleteRequestSchema = z.object({
  /** 条目相对根目录的路径。 */
  path: z.string(),
  /** 为 true 时不经回收站直接删除；回收站关闭时总是直接删除。 */
  isPermanent: z.boolean().default(false),
})

/** 删除的请求体。 */
export type DeleteRequest = z.infer<typeof deleteRequestSchema>

/**
 * 目标位置已有同名条目时的处理方式。fail：返回 409 ALREADY_EXISTS；rename：改用第一个空闲的加编号名称，
 * 如 `report (1).txt`；overwrite：先删除已有的条目（规则同删除接口，不要求彻底删除），再放入。
 */
export const conflictPolicySchema = z.enum(['fail', 'rename', 'overwrite'])

/** 目标位置已有同名条目时的处理方式。 */
export type ConflictPolicy = z.infer<typeof conflictPolicySchema>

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
  onConflict: conflictPolicySchema.default('fail'),
})

/** 移动和复制的请求体。 */
export type MoveCopyRequest = z.infer<typeof moveCopyRequestSchema>

/** 移动、复制和还原响应的 schema。 */
export const moveCopyResponseSchema = z.object({
  /** 新条目相对目标根目录的路径。 */
  path: z.string(),
  entry: entrySchema,
})

/** 移动、复制和还原的响应。 */
export type MoveCopyResponse = z.infer<typeof moveCopyResponseSchema>
