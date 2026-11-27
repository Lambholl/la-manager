import type { FastifyReply, FastifyRequest } from 'fastify'
import type { ErrorResponse } from '@la-manager/shared'
import { formatContentDisposition } from '../files/content-disposition.ts'
import { getContentType, isAttachmentOnly } from '../files/content-type.ts'
import { parseRange } from '../files/http-range.ts'
import type { ResolvedPath, Sandbox } from '../sandbox/sandbox.ts'

/** sendFile 的选项。 */
export interface SendFileOptions {
  /** 以附件形式下载；为 false 时浏览器内联显示，isAttachmentOnly 的类型除外。 */
  readonly isAttachment: boolean
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

// If-None-Match 用弱比较（RFC 9110 第 13.1.2 节）。
function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  return (
    header !== undefined &&
    header
      .split(',')
      .map((tag) => tag.trim().replace(/^W\//, ''))
      .some((tag) => tag === '*' || tag === etag)
  )
}

// If-Range 用强比较：弱 ETag 永不匹配；日期必须与 Last-Modified 完全相同（RFC 9110 第 13.1.5 节）。
function matchesIfRange(header: string | undefined, etag: string, lastModified: string): boolean {
  if (header === undefined) {
    return true
  }
  const value = header.trim()
  return value.startsWith('"') || value.startsWith('W/') ? value === etag : value === lastModified
}

/**
 * 发送解析过的文件内容：支持 HEAD、单个 Range、If-Range 和 If-None-Match；响应带 ETag、Last-Modified、
 * Content-Disposition，以及 `X-Content-Type-Options: nosniff` 和 `Content-Security-Policy: sandbox`。
 * 文件名取请求路径的最后一段。
 *
 * @throws SandboxError 同 Sandbox.openForRead。
 */
export async function sendFile(
  request: FastifyRequest,
  reply: FastifyReply,
  sandbox: Sandbox,
  file: ResolvedPath,
  options: SendFileOptions,
): Promise<FastifyReply> {
  const handle = await sandbox.openForRead(file)
  let isHandleOwnedByStream = false
  try {
    const { size, mtimeMs } = await handle.stat()
    const etag = `"${size.toString(16)}-${Math.trunc(mtimeMs).toString(16)}"`
    const lastModified = new Date(mtimeMs).toUTCString()
    reply.headers({
      etag,
      'last-modified': lastModified,
      'cache-control': 'no-cache',
      'accept-ranges': 'bytes',
      'x-content-type-options': 'nosniff',
      'content-security-policy': 'sandbox',
    })
    if (matchesIfNoneMatch(firstHeader(request.headers['if-none-match']), etag)) {
      return await reply.code(304).send()
    }
    const range = matchesIfRange(firstHeader(request.headers['if-range']), etag, lastModified)
      ? parseRange(request.headers.range, size)
      : null
    if (range === 'unsatisfiable') {
      return await reply
        .code(416)
        .header('content-range', `bytes */${size}`)
        .send({ code: 'RANGE_NOT_SATISFIABLE' } satisfies ErrorResponse)
    }
    const fileName = file.segments.at(-1) ?? ''
    const contentType = getContentType(fileName)
    const disposition =
      options.isAttachment || isAttachmentOnly(contentType) ? 'attachment' : 'inline'
    const start = range?.start ?? 0
    const end = range?.end ?? size - 1
    reply
      .code(range === null ? 200 : 206)
      .type(contentType)
      .header('content-disposition', formatContentDisposition(disposition, fileName))
      .header('content-length', String(end - start + 1))
    if (range !== null) {
      reply.header('content-range', `bytes ${start}-${end}/${size}`)
    }
    if (request.method === 'HEAD' || size === 0) {
      return await reply.send()
    }
    isHandleOwnedByStream = true
    return await reply.send(handle.createReadStream({ start, end }))
  } finally {
    if (!isHandleOwnedByStream) {
      await handle.close()
    }
  }
}
