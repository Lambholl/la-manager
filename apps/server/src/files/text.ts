import { createHash } from 'node:crypto'

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/** 文件内容的版本标识：内容的 SHA-256，base64url 编码。内容相同时版本相同。 */
export function getContentVersion(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('base64url')
}

/**
 * 把文件内容按 UTF-8 解码成文本，BOM 保留在开头。
 *
 * @returns 不是合法的 UTF-8 时返回 null。
 */
export function decodeText(data: Uint8Array): string | null {
  try {
    return decoder.decode(data)
  } catch (error) {
    // fatal 模式下遇到非法字节序列时抛 TypeError。
    if (error instanceof TypeError) {
      return null
    }
    throw error
  }
}
