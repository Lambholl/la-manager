import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'

// 允许 Markdown 里的 HTML（README 常用 <img>、<details> 等），渲染结果再由 DOMPurify 清洗。
const markdown = new MarkdownIt({ html: true, linkify: true })

// DOMPurify 默认已经去掉脚本、事件属性和 javascript: 链接。另外去掉样式和表单：样式能盖住或改写管理器自己的界面，
// 表单能伪装成管理器的输入框。
const SANITIZE_OPTIONS = {
  FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
  FORBID_ATTR: ['style'],
}

// 有协议（https:、mailto: 等）、以 `/` 开头或只有 `#` 片段的地址按原样保留。
const NON_RELATIVE_URL = /^(?:[a-z][a-z\d+.-]*:|\/|#)/i

/**
 * 把 Markdown 渲染成可以插入页面的 HTML：去掉脚本、事件属性、样式和表单；
 * 链接和图片的相对地址按 baseUrl 解析，链接在新标签页打开。
 *
 * @param baseUrl Markdown 文件所在文件夹的完整地址，以 `/` 结尾。
 */
export function renderMarkdown(source: string, baseUrl: string): string {
  const fragment = DOMPurify.sanitize(markdown.render(source), {
    ...SANITIZE_OPTIONS,
    RETURN_DOM_FRAGMENT: true,
  })
  for (const element of fragment.querySelectorAll('[href], [src]')) {
    for (const name of ['href', 'src']) {
      const value = element.getAttribute(name)
      if (value !== null && !NON_RELATIVE_URL.test(value)) {
        const url = new URL(value, baseUrl)
        element.setAttribute(name, url.pathname + url.search + url.hash)
      }
    }
  }
  for (const link of fragment.querySelectorAll('a[href]')) {
    if (!link.getAttribute('href')?.startsWith('#')) {
      link.setAttribute('target', '_blank')
      link.setAttribute('rel', 'noopener noreferrer')
    }
  }
  const container = document.createElement('div')
  container.append(fragment)
  return container.innerHTML
}
