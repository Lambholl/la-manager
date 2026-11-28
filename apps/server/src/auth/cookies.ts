/** 会话 cookie 的名称。 */
export const SESSION_COOKIE_NAME = 'la_session'

/**
 * 从 Cookie 请求头里取出一个 cookie 的值。
 *
 * @returns 没有这个 cookie 时返回 undefined。
 */
export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const separator = part.indexOf('=')
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim()
    }
  }
  return undefined
}

/**
 * 生成设置会话 cookie 的 Set-Cookie 值，带 `HttpOnly` 和 `SameSite=Strict`。
 *
 * @param value base64url 字符串，不需要转义。
 * @param isSecure 为 true 时带 `Secure`，浏览器只在 HTTPS 和本机地址上保存这个 cookie。
 * @param maxAgeMs 给出时 cookie 在这段时间后过期；不给时浏览器关闭即失效。
 */
export function formatSessionCookie(value: string, isSecure: boolean, maxAgeMs?: number): string {
  const attributes = [`${SESSION_COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict']
  if (isSecure) {
    attributes.push('Secure')
  }
  if (maxAgeMs !== undefined) {
    attributes.push(`Max-Age=${Math.floor(maxAgeMs / 1000)}`)
  }
  return attributes.join('; ')
}

/**
 * 生成删除会话 cookie 的 Set-Cookie 值。
 *
 * @param isSecure 与设置 cookie 时一致。
 */
export function formatClearedSessionCookie(isSecure: boolean): string {
  return formatSessionCookie('', isSecure, 0)
}
