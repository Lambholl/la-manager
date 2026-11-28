import { useMemo } from 'react'
import type { ReactElement } from 'react'
import { renderMarkdown } from './render-markdown.ts'
import styles from './MarkdownView.module.css'

/** MarkdownView 的参数。 */
export interface MarkdownViewProps {
  source: string
  /** Markdown 文件所在文件夹的完整地址，以 `/` 结尾；相对地址的链接和图片按它解析。 */
  baseUrl: string
}

/** 显示渲染后的 Markdown，其中的脚本、事件属性、样式和表单都已去掉。 */
export function MarkdownView({ source, baseUrl }: MarkdownViewProps): ReactElement {
  const html = useMemo(() => renderMarkdown(source, baseUrl), [source, baseUrl])
  // html 来自 renderMarkdown，已经过 DOMPurify 清洗。
  // eslint-disable-next-line react/no-danger
  return <article className={styles.markdown} dangerouslySetInnerHTML={{ __html: html }} />
}
