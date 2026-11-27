import { z } from 'zod'

/** 打包下载的路由模式，`:root` 为根目录名。响应是不压缩的 zip，以附件形式下载。 */
export const ARCHIVE_ROUTE = '/api/roots/:root/archive'

/** 打包下载查询参数的 schema。 */
export const archiveQuerySchema = z.object({
  /** 文件夹相对根目录的路径；空字符串表示根目录本身。 */
  path: z.string().default(''),
  /**
   * 选中的条目名称，可以重复这个参数选多项；不写时打包 path 这个文件夹本身。
   * 每一项是 path 里的一个名称，不含 `/`。
   */
  names: z.preprocess(
    (value) => (typeof value === 'string' ? [value] : value),
    z
      .array(z.string().refine((name) => name !== '' && !name.includes('/')))
      .min(1)
      .optional(),
  ),
})

/** 打包下载的查询参数。 */
export type ArchiveQuery = z.infer<typeof archiveQuerySchema>
