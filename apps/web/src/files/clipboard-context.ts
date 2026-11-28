import { createContext, use } from 'react'
import type { EntryLocation } from '../api/file-operations.ts'

/** 剪贴板里的一个条目。 */
export interface ClipboardItem extends EntryLocation {
  name: string
}

/** 剪切或复制下来、等待粘贴的条目。 */
export interface FileClipboard {
  /** cut：粘贴时移动，粘贴后清空剪贴板；copy：粘贴时复制，剪贴板保留。 */
  mode: 'cut' | 'copy'
  items: readonly ClipboardItem[]
}

/** 剪贴板的内容和修改函数。 */
export interface ClipboardContextValue {
  /** 没有剪切或复制过时为 null。 */
  clipboard: FileClipboard | null
  setClipboard: (clipboard: FileClipboard | null) => void
}

/** 在页面之间保留的剪贴板，由应用根组件提供。 */
export const clipboardContext = createContext<ClipboardContextValue | null>(null)

/**
 * 取剪贴板。
 *
 * @throws Error 组件不在 clipboardContext 之内时抛出。
 */
export function useClipboard(): ClipboardContextValue {
  const value = use(clipboardContext)
  if (value === null) {
    throw new Error('useClipboard must be used inside clipboardContext')
  }
  return value
}
