import {
  ARCHIVE_ROUTE,
  DOWNLOAD_LINKS_PATH,
  DOWNLOAD_QUERY_PARAM,
  REVOKE_DOWNLOAD_LINKS_PATH,
  UPLOADS_ROUTE,
  UPLOAD_CONTENT_TYPE,
  downloadLinksResponseSchema,
  getDirectLinkPath,
  getRootRoutePath,
  getUploadPath,
  startUploadResponseSchema,
  uploadChunkResponseSchema,
} from '@la-manager/shared'
import type {
  ConflictPolicy,
  DownloadLinksRequest,
  DownloadLinksResponse,
  StartUploadRequest,
  StartUploadResponse,
  UploadChunkResponse,
} from '@la-manager/shared'
import type { ApiClient } from './api-client.ts'
import type { EntryLocation } from './file-operations.ts'

/**
 * 开始上传一个文件。
 *
 * @param name 文件相对 folder 的路径，段之间用 `/` 分隔；缺少的子文件夹由后端新建。
 * @throws ApiError onConflict 为 fail 且已有同名条目（ALREADY_EXISTS）、文件超过大小上限（FILE_TOO_LARGE）等。
 * @throws DOMException signal 中止时以 AbortError 拒绝。
 */
export async function startUpload(
  client: ApiClient,
  folder: EntryLocation,
  name: string,
  size: number,
  onConflict: ConflictPolicy,
  signal?: AbortSignal,
): Promise<StartUploadResponse> {
  const body: StartUploadRequest = { path: folder.path, name, size, onConflict }
  return client.requestJson(
    'POST',
    getRootRoutePath(UPLOADS_ROUTE, folder.root),
    startUploadResponseSchema,
    { body, signal },
  )
}

/**
 * 发送一块从 offset 开始的内容；发送过程中以这一块已发送的字节数调用 onProgress。
 *
 * @throws ApiError 上一块还在写入（UPLOAD_BUSY）、上传已结束或超时（NOT_FOUND），以及内容收齐后放到目标位置时的冲突错误。
 * @throws DOMException signal 中止时以 AbortError 拒绝。
 */
export async function sendUploadChunk(
  client: ApiClient,
  id: string,
  offset: number,
  chunk: Blob,
  onProgress: (sentBytes: number) => void,
  signal: AbortSignal,
): Promise<UploadChunkResponse> {
  return client.requestBinary('PUT', getUploadPath(id), uploadChunkResponseSchema, {
    query: { offset: String(offset) },
    body: chunk,
    contentType: UPLOAD_CONTENT_TYPE,
    onProgress,
    signal,
  })
}

/**
 * 取消上传并删除已收到的内容。
 *
 * @throws ApiError 没有这次上传（NOT_FOUND）等。
 */
export async function cancelUpload(client: ApiClient, id: string): Promise<void> {
  await client.requestEmpty('DELETE', getUploadPath(id))
}

/** 以附件形式下载单个文件的地址（不含协议和主机）。 */
export function getFileDownloadPath(file: EntryLocation): string {
  return `${getDirectLinkPath(file.root, file.path)}?${DOWNLOAD_QUERY_PARAM}`
}

/**
 * 打包下载的地址（不含协议和主机）。
 *
 * @param names folder 里选中的条目名称；不传时打包 folder 本身。
 */
export function getArchivePath(folder: EntryLocation, names?: readonly string[]): string {
  const params = new URLSearchParams({ path: folder.path })
  for (const name of names ?? []) {
    params.append('names', name)
  }
  return `${getRootRoutePath(ARCHIVE_ROUTE, folder.root)}?${params.toString()}`
}

/**
 * 为一个根目录里的文件和文件夹生成下载链接，文件夹展开为其中的文件。
 *
 * @throws ApiError 路径不存在等。
 */
export async function createDownloadLinks(
  client: ApiClient,
  root: string,
  paths: readonly string[],
): Promise<DownloadLinksResponse> {
  const body: DownloadLinksRequest = { root, paths: [...paths] }
  return client.requestJson('POST', DOWNLOAD_LINKS_PATH, downloadLinksResponseSchema, { body })
}

/**
 * 作废已发出的全部签名下载链接。
 *
 * @throws ApiError 请求失败。
 */
export async function revokeDownloadLinks(client: ApiClient): Promise<void> {
  await client.requestEmpty('POST', REVOKE_DOWNLOAD_LINKS_PATH)
}
