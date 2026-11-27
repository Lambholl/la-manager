import type { Entry } from '@la-manager/shared'
import type { SortState } from './FileList.tsx'

/**
 * 按排序方式排好条目，返回新数组：文件夹总在文件前面，再按排序列比较。
 * 名称按 UTF-16 码元比较，结果不随界面语言和浏览器区域变化。
 */
export function sortEntries(entries: readonly Entry[], sort: SortState): Entry[] {
  const direction = sort.direction === 'ascending' ? 1 : -1
  return [...entries].sort((a, b) => {
    if ((a.kind === 'directory') !== (b.kind === 'directory')) {
      return a.kind === 'directory' ? -1 : 1
    }
    if (sort.key === 'size') {
      return (a.size - b.size) * direction
    }
    if (sort.key === 'modified') {
      return (a.modifiedAtMs - b.modifiedAtMs) * direction
    }
    return (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) * direction
  })
}
