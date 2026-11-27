import { z } from 'zod'

/** 直链的路径前缀，完整形式为 `/f/<根目录名>/<相对路径>`。 */
export const DIRECT_LINK_PREFIX = '/f/'
/** 签名下载链接的路径前缀，完整形式为 `/dl/<token>/<文件名>`。 */
export const DOWNLOAD_LINK_PREFIX = '/dl/'
/** 直链带上这个查询参数时，文件以附件形式下载，不在浏览器里打开。 */
export const DOWNLOAD_QUERY_PARAM = 'download'
/** 生成批量下载链接。 */
export const DOWNLOAD_LINKS_PATH = '/api/download-links'
/** 作废已发出的全部签名下载链接。 */
export const REVOKE_DOWNLOAD_LINKS_PATH = '/api/download-links/revoke'

function encodeSegments(segments: readonly string[]): string {
  return segments.map((segment) => encodeURIComponent(segment)).join('/')
}

/**
 * 文件的直链地址（不含协议和主机）。
 *
 * @param path 相对根目录的路径，段之间用 `/` 分隔。
 */
export function getDirectLinkPath(rootName: string, path: string): string {
  const segments = path.split('/').filter((segment) => segment !== '')
  return DIRECT_LINK_PREFIX + encodeSegments([rootName, ...segments])
}

/** 签名下载链接的地址（不含协议和主机）。 */
export function getDownloadLinkPath(token: string, fileName: string): string {
  return DOWNLOAD_LINK_PREFIX + encodeSegments([token, fileName])
}

/** 生成批量下载链接请求体的 schema。 */
export const downloadLinksRequestSchema = z.object({
  root: z.string(),
  /** 相对根目录的路径；文件夹展开为其中各级子文件夹里的文件，跳过被排除的内容。 */
  paths: z.array(z.string()).min(1),
})

/** 生成批量下载链接的请求体。 */
export type DownloadLinksRequest = z.infer<typeof downloadLinksRequestSchema>

/** 生成批量下载链接响应的 schema。 */
export const downloadLinksResponseSchema = z.object({
  /** 完整的下载地址：公开根目录为直链，私有根目录为签名下载链接。 */
  urls: z.array(z.string()),
  /** 链接数超过上限时为 true，只返回了前面的部分。 */
  isTruncated: z.boolean(),
})

/** 生成批量下载链接的响应。 */
export type DownloadLinksResponse = z.infer<typeof downloadLinksResponseSchema>
