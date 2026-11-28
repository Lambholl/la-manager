import { ArrowDown, ArrowUp, Download, FolderOpen, FolderUp, Link2 } from 'lucide-react'
import { useRef } from 'react'
import type { ReactElement } from 'react'
import { Checkbox } from '../components/Checkbox.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { formatDateTime, formatSize } from '../format.ts'
import type { MessageKey } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { getItemLocation, getNextSort, toggleRowSelected } from './file-table.ts'
import type { FileItem, FileTable, SortKey, SortState } from './file-table.ts'
import { FileIcon } from './FileIcon.tsx'
import styles from './FileList.module.css'
import { useVirtualRows } from './use-virtual-rows.ts'

/** FileList 和 FileGrid 共用的参数。 */
export interface FileViewProps {
  /** 已排好序的条目和选中状态。 */
  table: FileTable
  /** 点击条目名称时触发。 */
  onOpen: (item: FileItem) => void
  /** 点击文件的下载按钮时触发。下载按钮只在鼠标悬停或键盘聚焦到文件上时显示，触屏不显示。 */
  onDownload: (item: FileItem) => void
  /** 传入时在最前面显示 `..`，点击时触发；在根目录本身时不传。 */
  onOpenParent?: (() => void) | undefined
  /** 为 true 时在名称下面显示条目所在的文件夹，如搜索结果。默认 false。 */
  isLocationShown?: boolean | undefined
  /** 没有条目时显示的提示。 */
  emptyMessage: string
}

/** FileList 的参数。 */
export interface FileListProps extends FileViewProps {
  sort: SortState
  /** 点击列标题时触发：点当前排序列切换方向，点其他列按升序排。 */
  onSortChange: (sort: SortState) => void
}

const COLUMN_LABELS: Readonly<Record<SortKey, MessageKey>> = {
  name: 'columnName',
  size: 'columnSize',
  modified: 'columnModified',
}

// 宽屏一行的高度，窄屏和显示位置的行更高，渲染后按实际高度修正。
const ESTIMATED_ROW_HEIGHT_PX = 44

/**
 * 以表格显示条目：复选框、图标和名称、大小、修改时间，列标题可以排序。
 * 只渲染滚动到可见范围附近的行；没有条目时在表格里显示 emptyMessage。
 */
export function FileList({
  table,
  onOpen,
  onDownload,
  onOpenParent,
  isLocationShown = false,
  emptyMessage,
  sort,
  onSortChange,
}: FileListProps): ReactElement {
  const t = useTranslate()
  const rows = table.getRowModel().rows
  const isAllSelected = table.getIsAllRowsSelected()
  const bodyRef = useRef<HTMLDivElement>(null)
  const { virtualizer, indexes, paddingTop, paddingBottom } = useVirtualRows({
    count: rows.length,
    estimatedRowHeight: ESTIMATED_ROW_HEIGHT_PX,
    getRowKey: (index) => rows[index]?.id ?? '',
    bodyRef,
  })
  // 列标题占第 1 行，`..` 占一行，条目从其后开始编号。
  const firstRowIndex = onOpenParent === undefined ? 2 : 3

  function renderSortButton(key: SortKey): ReactElement {
    const isActive = sort.key === key
    const Arrow = sort.direction === 'ascending' ? ArrowUp : ArrowDown
    return (
      <button
        type="button"
        className={styles.sortButton}
        data-active={isActive ? '' : undefined}
        onClick={() => onSortChange(getNextSort(sort, key))}
      >
        {t(COLUMN_LABELS[key])}
        {isActive ? <Arrow size={14} aria-hidden /> : null}
      </button>
    )
  }

  function getAriaSort(key: SortKey): 'ascending' | 'descending' | undefined {
    return sort.key === key ? sort.direction : undefined
  }

  return (
    <div role="table" aria-rowcount={rows.length + firstRowIndex - 1} className={styles.table}>
      <div role="rowgroup" className={styles.headerGroup}>
        <div role="row" aria-rowindex={1} className={`${styles.row} ${styles.header}`}>
          <div role="columnheader" className={`${styles.cell} ${styles.checkCell}`}>
            <Checkbox
              label={t('selectAll')}
              checked={isAllSelected}
              // getIsSomeRowsSelected 在全部选中时也为 true。
              indeterminate={!isAllSelected && table.getIsSomeRowsSelected()}
              disabled={rows.length === 0}
              onCheckedChange={(checked) => table.toggleAllRowsSelected(checked)}
            />
          </div>
          <div role="columnheader" aria-sort={getAriaSort('name')} className={styles.cell}>
            {renderSortButton('name')}
          </div>
          <div
            role="columnheader"
            aria-sort={getAriaSort('size')}
            className={`${styles.cell} ${styles.numeric}`}
          >
            {renderSortButton('size')}
          </div>
          <div
            role="columnheader"
            aria-sort={getAriaSort('modified')}
            className={`${styles.cell} ${styles.numeric}`}
          >
            {renderSortButton('modified')}
          </div>
        </div>
      </div>
      {onOpenParent === undefined && rows.length > 0 ? null : (
        <div role="rowgroup" className={styles.rows}>
          {onOpenParent === undefined ? null : (
            <div role="row" aria-rowindex={2} className={styles.row}>
              <div role="cell" className={styles.checkCell} />
              <div role="cell" className={styles.cell}>
                <button
                  type="button"
                  className={`${styles.name} ${styles.directory}`}
                  aria-label={t('parentFolder')}
                  title={t('parentFolder')}
                  onClick={onOpenParent}
                >
                  <FolderUp size={20} aria-hidden />
                  <span className={styles.label}>..</span>
                </button>
              </div>
              <div role="cell" className={styles.numeric} />
              <div role="cell" className={styles.numeric} />
            </div>
          )}
          {rows.length === 0 ? (
            <div role="row" className={`${styles.row} ${styles.emptyRow}`}>
              <div role="cell" aria-colspan={4} className={styles.empty}>
                <FolderOpen size={20} aria-hidden />
                {emptyMessage}
              </div>
            </div>
          ) : null}
        </div>
      )}
      <div
        ref={bodyRef}
        role="rowgroup"
        className={styles.rows}
        style={{ paddingTop, paddingBottom }}
      >
        {indexes.map((index) => {
          const row = rows[index]
          if (row === undefined) {
            return null
          }
          const item = row.original
          const isSelected = row.getIsSelected()
          const size = item.kind === 'file' ? formatSize(item.size) : ''
          const modified = formatDateTime(item.modifiedAtMs)
          return (
            <div
              key={row.id}
              ref={virtualizer.measureElement}
              data-index={index}
              data-row-id={row.id}
              role="row"
              aria-rowindex={index + firstRowIndex}
              aria-selected={isSelected}
              className={styles.row}
            >
              <div role="cell" className={`${styles.cell} ${styles.checkCell}`}>
                <Checkbox
                  label={t('selectEntry', item.name)}
                  checked={isSelected}
                  onCheckedChange={(checked, event) => toggleRowSelected(row, checked, event)}
                />
              </div>
              <div role="cell" className={`${styles.cell} ${styles.nameCell}`}>
                <button
                  type="button"
                  className={[styles.name, item.kind === 'directory' ? styles.directory : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onOpen(item)}
                >
                  <FileIcon entry={item} />
                  <span
                    className={[styles.text, isLocationShown ? styles.withLocation : '']
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <span className={styles.label}>{item.name}</span>
                    {isLocationShown ? (
                      <span className={styles.location}>{getItemLocation(item)}</span>
                    ) : null}
                    <span className={styles.details}>
                      {size === '' ? modified : `${modified} · ${size}`}
                    </span>
                  </span>
                  {item.isSymlink ? (
                    <Link2 size={14} className={styles.symlink} aria-label={t('symlink')} />
                  ) : null}
                </button>
                {item.kind === 'file' ? (
                  <IconButton
                    size="small"
                    className={styles.download}
                    icon={<Download size={16} />}
                    label={t('download')}
                    onClick={() => onDownload(item)}
                  />
                ) : null}
              </div>
              <div role="cell" className={`${styles.cell} ${styles.numeric}`}>
                {size}
              </div>
              <div role="cell" className={`${styles.cell} ${styles.numeric}`}>
                {modified}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
