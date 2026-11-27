import { z } from 'zod'
import { conflictPolicySchema, moveCopyResponseSchema } from './file-operations.ts'

/** 开始上传一个文件的路由模式，`:root` 为根目录名。 */
export const UPLOADS_ROUTE = '/api/roots/:root/uploads'
/** 一次上传的路由模式：PUT 发送一块内容，DELETE 取消上传。 */
export const UPLOAD_ROUTE = '/api/uploads/:id'
/** 上传内容的请求体类型。 */
export const UPLOAD_CONTENT_TYPE = 'application/octet-stream'

/** 填出一次上传的地址。 */
export function getUploadPath(id: string): string {
  return UPLOAD_ROUTE.replace(':id', encodeURIComponent(id))
}

/** UPLOAD_ROUTE 路由参数的 schema。 */
export const uploadParamsSchema = z.object({ id: z.string().regex(/^[0-9a-f]{32}$/) })

/** 开始上传请求体的 schema。 */
export const startUploadRequestSchema = z.object({
  /** 已存在的文件夹，相对根目录；空字符串表示根目录本身。 */
  path: z.string().default(''),
  /** 文件相对 path 的路径，段之间用 `/` 分隔；上传文件夹时含子文件夹，缺少的子文件夹随即新建。 */
  name: z.string(),
  /** 文件的字节数。 */
  size: z.number().int().nonnegative(),
  /** 目标位置已有同名条目时的处理方式；fail 在开始上传时检查，rename 和 overwrite 在内容传完时执行。 */
  onConflict: conflictPolicySchema.default('fail'),
})

/** 开始上传的请求体。 */
export type StartUploadRequest = z.infer<typeof startUploadRequestSchema>

/** 开始上传响应的 schema。 */
export const startUploadResponseSchema = z.object({
  id: z.string(),
  /** 每块内容的最大字节数。 */
  chunkSizeBytes: z.number().int().positive(),
})

/** 开始上传的响应。 */
export type StartUploadResponse = z.infer<typeof startUploadResponseSchema>

/** 发送一块内容的查询参数的 schema。 */
export const uploadChunkQuerySchema = z.object({
  /** 这块内容在文件里的起始字节位置，不能大于已收到的字节数；重发已收到的范围时覆盖原内容。 */
  offset: z
    .string()
    .regex(/^\d+$/)
    .transform((value) => Number(value)),
})

/** 发送一块内容的响应的 schema。 */
export const uploadChunkResponseSchema = z.object({
  /** 从文件开头起连续收到的字节数。 */
  receivedBytes: z.number(),
  /** 收齐全部内容、文件已放到目标位置时出现；此后这次上传的地址失效。 */
  uploaded: moveCopyResponseSchema.optional(),
})

/** 发送一块内容的响应。 */
export type UploadChunkResponse = z.infer<typeof uploadChunkResponseSchema>
