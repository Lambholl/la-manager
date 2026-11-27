/** 一段字节范围，start 和 end 都含在内。 */
export interface ByteRange {
  readonly start: number
  readonly end: number
}

/**
 * 解析 Range 请求头（RFC 9110 第 14.2 节），只处理单个 `bytes` 范围。
 *
 * @param size 文件的字节数。
 * @returns 没有 Range 头、写法不对或含多个范围时返回 null，按完整文件响应；
 * 范围不在文件之内时返回 `unsatisfiable`。end 超出文件时截到最后一个字节。
 */
export function parseRange(
  header: string | undefined,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '')
  const first = match?.[1] ?? ''
  const last = match?.[2] ?? ''
  if (match === null || (first === '' && last === '')) {
    return null
  }
  if (first === '') {
    const suffixLength = Number(last)
    return suffixLength === 0 || size === 0
      ? 'unsatisfiable'
      : { start: Math.max(0, size - suffixLength), end: size - 1 }
  }
  const start = Number(first)
  if (last !== '' && Number(last) < start) {
    return null
  }
  if (start >= size) {
    return 'unsatisfiable'
  }
  return { start, end: last === '' ? size - 1 : Math.min(Number(last), size - 1) }
}
