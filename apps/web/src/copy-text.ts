/**
 * 把文字写进系统剪贴板。
 *
 * @returns 写入成功时为 true；页面不是 HTTPS 或本机地址（浏览器不提供剪贴板接口）、或浏览器拒绝写入时为 false。
 */
export async function copyText(text: string): Promise<boolean> {
  // 剪贴板接口只在安全上下文里存在，通过局域网 HTTP 地址打开时为 undefined。
  if (!window.isSecureContext || navigator.clipboard === undefined) {
    return false
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 页面没有焦点或用户拒绝了权限；调用方改为显示文字让用户手动复制。
    return false
  }
}
