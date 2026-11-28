import type { SearchResponse } from '@la-manager/shared'
import {
  createColumnHelper,
  createSortedRowModel,
  functionalUpdate,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import type { ColumnSort, ReactTable, Row, RowSelectionState, SortFn } from '@tanstack/react-table'
import { useMemo } from 'react'
import { compareNames } from './compare-names.ts'

/** 列表和网格里的一项：条目和它相对根目录的路径，路径在同一个表格里唯一。 */
export type FileItem = SearchResponse['results'][number]

/** 排序依据。 */
export type SortKey = 'name' | 'size' | 'modified'

/** 当前的排序方式。文件夹总排在文件前面，再按排序依据比较。 */
export interface SortState {
  key: SortKey
  direction: 'ascending' | 'descending'
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowSelectionFeature,
})

type FileSortFn = SortFn<typeof features, FileItem>

const compareKind: FileSortFn = (a, b) =>
  (a.original.kind === 'directory' ? 0 : 1) - (b.original.kind === 'directory' ? 0 : 1)
const compareName: FileSortFn = (a, b) => compareNames(a.original.name, b.original.name)
const compareSize: FileSortFn = (a, b) => a.original.size - b.original.size
const compareModified: FileSortFn = (a, b) => a.original.modifiedAtMs - b.original.modifiedAtMs

const helper = createColumnHelper<typeof features, FileItem>()
const columns = helper.columns([
  helper.accessor('kind', { sortFn: compareKind }),
  helper.accessor('name', { sortFn: compareName }),
  helper.accessor('size', { sortFn: compareSize }),
  helper.accessor('modifiedAtMs', { id: 'modified', sortFn: compareModified }),
])

const DIRECTORIES_FIRST: ColumnSort = { id: 'kind', desc: false }
const BY_NAME: ColumnSort = { id: 'name', desc: false }

// 表格按排序状态逐项比较：先按种类把文件夹排前面，再按选中的列；大小或时间相同时按名称。
function getSortingState(sort: SortState): ColumnSort[] {
  const selected = { id: sort.key, desc: sort.direction === 'descending' }
  return sort.key === 'name'
    ? [DIRECTORIES_FIRST, selected]
    : [DIRECTORIES_FIRST, selected, BY_NAME]
}

function isShiftEvent(event: unknown): boolean {
  return (
    typeof event === 'object' && event !== null && 'shiftKey' in event && event.shiftKey === true
  )
}

/** 文件列表和网格共用的表格。 */
export type FileTable = ReactTable<typeof features, FileItem>

/** 表格里的一行。 */
export type FileRow = Row<typeof features, FileItem>

/** useFileTable 的参数。 */
export interface FileTableOptions {
  /** 不需要排好序；同一个数组不变时表格不重新排序。 */
  items: FileItem[]
  sort: SortState
  /** 选中的条目，以路径为键。 */
  rowSelection: RowSelectionState
  /** 勾选、取消勾选或全选时以新的选中状态触发。 */
  onRowSelectionChange: (rowSelection: RowSelectionState) => void
}

/** 创建按 sort 排序、以路径标识每一行的表格，选中状态由调用方保存。 */
export function useFileTable({
  items,
  sort,
  rowSelection,
  onRowSelectionChange,
}: FileTableOptions): FileTable {
  const sorting = useMemo(() => getSortingState(sort), [sort])
  return useTable({
    features,
    columns,
    data: items,
    getRowId: (item) => item.path,
    state: { sorting, rowSelection },
    onRowSelectionChange: (updater) =>
      onRowSelectionChange(functionalUpdate(updater, rowSelection)),
    isRowRangeSelectionEvent: isShiftEvent,
  })
}

/**
 * 按复选框的新状态选中或取消选中 row。
 * 按住 Shift 时改变从上一次点过的行到 row 之间的所有行。
 */
export function toggleRowSelected(row: FileRow, checked: boolean, event: Event): void {
  // 这个处理函数从 event.target.checked 读新状态，从 shiftKey 判断范围选择；Base UI 的复选框不是原生 input，按这个形状传入。
  row.getToggleSelectedHandler()({ target: { checked }, shiftKey: isShiftEvent(event) })
}

/** 条目所在的文件夹，以 `/` 开头、相对根目录，如 `/docs/2026`；直接在根目录下时为 `/`。 */
export function getItemLocation(item: FileItem): string {
  const separatorIndex = item.path.lastIndexOf('/')
  return separatorIndex === -1 ? '/' : `/${item.path.slice(0, separatorIndex)}`
}

/** 选择按 key 排序后的排序方式：key 已是当前排序依据时切换方向，否则按升序。 */
export function getNextSort(sort: SortState, key: SortKey): SortState {
  return {
    key,
    direction: sort.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending',
  }
}
