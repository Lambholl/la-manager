import { z } from 'zod'

/** 列出当前身份能浏览的根目录。 */
export const ROOTS_PATH = '/api/roots'
/** 列目录的路由模式，`:root` 为根目录名。 */
export const ENTRIES_ROUTE = '/api/roots/:root/entries'
/** 搜索的路由模式，`:root` 为根目录名。 */
export const SEARCH_ROUTE = '/api/roots/:root/search'

/** 列目录的地址。 */
export function getEntriesPath(rootName: string): string {
  return ENTRIES_ROUTE.replace(':root', encodeURIComponent(rootName))
}

/** 搜索的地址。 */
export function getSearchPath(rootName: string): string {
  return SEARCH_ROUTE.replace(':root', encodeURIComponent(rootName))
}

/** 带 `:root` 的路由参数的 schema。 */
export const rootParamsSchema = z.object({ root: z.string() })

/** 根目录列表响应的 schema。 */
export const rootsResponseSchema = z.object({
  roots: z.array(z.object({ name: z.string(), isPublic: z.boolean() })),
})

/** 根目录列表的响应。 */
export type RootsResponse = z.infer<typeof rootsResponseSchema>

/** 文件夹里一个条目的 schema。 */
export const entrySchema = z.object({
  name: z.string(),
  /** 符号链接按目标的类型；FIFO、套接字、设备文件和目标不存在的符号链接为 other。 */
  kind: z.enum(['file', 'directory', 'other']),
  isSymlink: z.boolean(),
  /** 字节数；kind 为 other 时为 0。 */
  size: z.number(),
  modifiedAtMs: z.number(),
})

/** 文件夹里的一个条目。 */
export type Entry = z.infer<typeof entrySchema>

/** 列目录查询参数的 schema。 */
export const entriesQuerySchema = z.object({
  /** 相对根目录的路径，段之间用 `/` 分隔；空字符串表示根目录本身。 */
  path: z.string().default(''),
})

/** 列目录响应的 schema。条目不排序。 */
export const entriesResponseSchema = z.object({ entries: z.array(entrySchema) })

/** 列目录的响应。 */
export type EntriesResponse = z.infer<typeof entriesResponseSchema>

/** 搜索查询参数的 schema。 */
export const searchQuerySchema = z.object({
  /** 从这个文件夹开始搜索其中的全部子文件夹。 */
  path: z.string().default(''),
  /** 文件名里包含的文字，不区分大小写。 */
  query: z.string().min(1),
})

/** 搜索结果一项的 schema。 */
export const searchResultSchema = entrySchema.extend({
  /** 条目相对根目录的路径。 */
  path: z.string(),
})

/** 搜索响应的 schema。结果不排序。 */
export const searchResponseSchema = z.object({
  results: z.array(searchResultSchema),
  /** 结果超过上限时为 true，只返回了前面的部分。 */
  isTruncated: z.boolean(),
})

/** 搜索的响应。 */
export type SearchResponse = z.infer<typeof searchResponseSchema>
