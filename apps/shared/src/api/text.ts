import { z } from 'zod'

/** 读取（GET）和保存（PUT）文本文件的路由模式，`:root` 为根目录名。 */
export const TEXT_ROUTE = '/api/roots/:root/text'

/** 读取和保存文本文件的地址。 */
export function getTextPath(rootName: string): string {
  return TEXT_ROUTE.replace(':root', encodeURIComponent(rootName))
}

/** 读取文本文件查询参数的 schema。 */
export const textQuerySchema = z.object({
  /** 文件相对根目录的路径。 */
  path: z.string(),
})

/** 读取文本文件响应的 schema。 */
export const textResponseSchema = z.object({
  /** 文件内容；有 BOM 时保留在开头。 */
  content: z.string(),
  /** 内容的版本标识，保存时原样带回。 */
  version: z.string(),
})

/** 读取文本文件的响应。 */
export type TextResponse = z.infer<typeof textResponseSchema>

/** 保存文本文件请求体的 schema。 */
export const saveTextRequestSchema = z.object({
  /** 文件相对根目录的路径。 */
  path: z.string(),
  content: z.string(),
  /** 读取或上次保存时得到的版本标识；与文件当前内容不符时返回 409 FILE_MODIFIED。 */
  version: z.string(),
})

/** 保存文本文件的请求体。 */
export type SaveTextRequest = z.infer<typeof saveTextRequestSchema>

/** 保存文本文件响应的 schema。 */
export const saveTextResponseSchema = z.object({
  /** 保存后内容的版本标识。 */
  version: z.string(),
})

/** 保存文本文件的响应。 */
export type SaveTextResponse = z.infer<typeof saveTextResponseSchema>
