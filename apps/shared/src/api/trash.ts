import { z } from 'zod'
import { conflictPolicySchema } from './file-operations.ts'
import { entrySchema } from './files.ts'

/** 列出根目录回收站的路由模式，`:root` 为根目录名。 */
export const TRASH_ROUTE = '/api/roots/:root/trash'
/** 还原回收站里的一项。 */
export const TRASH_RESTORE_ROUTE = '/api/roots/:root/trash/restore'
/** 彻底删除回收站里的一项。 */
export const TRASH_PURGE_ROUTE = '/api/roots/:root/trash/purge'
/** 清空根目录的回收站。 */
export const TRASH_EMPTY_ROUTE = '/api/roots/:root/trash/empty'

/** 回收站一项的 schema。name 等条目信息是删除前的名称和删除时的状态。 */
export const trashItemSchema = entrySchema.extend({
  id: z.string(),
  /** 删除前相对根目录的路径。 */
  path: z.string(),
  deletedAtMs: z.number(),
})

/** 回收站的一项。 */
export type TrashItem = z.infer<typeof trashItemSchema>

/** 回收站列表响应的 schema。不排序。 */
export const trashResponseSchema = z.object({ items: z.array(trashItemSchema) })

/** 回收站列表的响应。 */
export type TrashResponse = z.infer<typeof trashResponseSchema>

/** 彻底删除回收站一项的请求体的 schema。 */
export const purgeRequestSchema = z.object({ id: z.string() })

/** 彻底删除回收站一项的请求体。 */
export type PurgeRequest = z.infer<typeof purgeRequestSchema>

/** 还原请求体的 schema。原文件夹不存在时逐级新建。 */
export const restoreRequestSchema = z.object({
  id: z.string(),
  /** 原路径上已有条目时的处理方式。 */
  onConflict: conflictPolicySchema.default('fail'),
})

/** 还原的请求体。 */
export type RestoreRequest = z.infer<typeof restoreRequestSchema>
