import {
  TEXT_ROUTE,
  getRootRoutePath,
  saveTextResponseSchema,
  textResponseSchema,
} from '@la-manager/shared'
import type { SaveTextRequest, SaveTextResponse, TextResponse } from '@la-manager/shared'
import type { ApiClient } from './api-client.ts'
import type { EntryLocation } from './file-operations.ts'

/**
 * 读取文本文件的内容和版本标识。
 *
 * @throws ApiError 文件超过可编辑大小上限（FILE_TOO_LARGE）、不是 UTF-8 文本（NOT_TEXT）等。
 * @throws DOMException signal 中止时以 AbortError 拒绝。
 */
export function readText(
  client: ApiClient,
  file: EntryLocation,
  signal?: AbortSignal,
): Promise<TextResponse> {
  return client.requestJson('GET', getRootRoutePath(TEXT_ROUTE, file.root), textResponseSchema, {
    query: { path: file.path },
    signal,
  })
}

/**
 * 保存文本文件。
 *
 * @param version 读取或上次保存时得到的版本标识。
 * @returns 保存后内容的版本标识。
 * @throws ApiError 文件在 version 之后被修改过（FILE_MODIFIED）、内容超过可编辑大小上限（FILE_TOO_LARGE）等。
 */
export function saveText(
  client: ApiClient,
  file: EntryLocation,
  content: string,
  version: string,
): Promise<SaveTextResponse> {
  const body: SaveTextRequest = { path: file.path, content, version }
  return client.requestJson(
    'PUT',
    getRootRoutePath(TEXT_ROUTE, file.root),
    saveTextResponseSchema,
    { body },
  )
}
