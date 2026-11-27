/**
 * 生成 Content-Disposition 响应头（RFC 6266）：`filename` 是 ASCII 的替代名称，非 ASCII 字符、引号、
 * 反斜杠和 `%` 换成 `_`；`filename*` 是 UTF-8 百分号编码的原名称。
 */
export function formatContentDisposition(type: 'inline' | 'attachment', fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\%]/g, '_')
  // encodeURIComponent 不编码的字符里，'()* 不在 RFC 8187 的 attr-char 之内。
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`
}
