import { Download, FolderOpen, FolderUp, Link2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactElement, RefObject } from 'react'
import { Checkbox } from '../components/Checkbox.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { formatSize } from '../format.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { getItemLocation, toggleRowSelected } from './file-table.ts'
import type { FileRow } from './file-table.ts'
import { FileIcon } from './FileIcon.tsx'
import styles from './FileGrid.module.css'
import type { FileViewProps } from './FileList.tsx'
import { useVirtualRows } from './use-virtual-rows.ts'

// 一行格子加行间距的高度，渲染后按实际高度修正。
const ESTIMATED_ROW_HEIGHT_PX = 140

// 网格的列数由 CSS 按宽度决定，从计算后的列宽列表数出来。
function useColumnCount(gridRef: RefObject<HTMLElement | null>): number {
  const [columnCount, setColumnCount] = useState(1)
  useEffect(() => {
    const grid = gridRef.current
    if (grid === null) {
      return undefined
    }
    const observer = new ResizeObserver(() => {
      const tracks = getComputedStyle(grid).gridTemplateColumns.split(' ').length
      setColumnCount(Math.max(1, tracks))
    })
    observer.observe(grid)
    return () => observer.disconnect()
  }, [gridRef])
  return columnCount
}

/**
 * 以图标网格显示条目，每格显示图标、名称和文件大小；没有条目时显示 emptyMessage。
 * 只渲染滚动到可见范围附近的几行格子。
 */
export function FileGrid({
  table,
  onOpen,
  onDownload,
  onOpenParent,
  isLocationShown = false,
  emptyMessage,
}: FileViewProps): ReactElement {
  const t = useTranslate()
  const rows = table.getRowModel().rows
  const gridRef = useRef<HTMLDivElement>(null)
  const columnCount = useColumnCount(gridRef)
  // `..` 占第一格，条目从其后开始排。
  const tiles: readonly (FileRow | 'parent')[] =
    onOpenParent === undefined ? rows : ['parent', ...rows]
  const { virtualizer, indexes, paddingTop, paddingBottom } = useVirtualRows({
    count: Math.ceil(tiles.length / columnCount),
    estimatedRowHeight: ESTIMATED_ROW_HEIGHT_PX,
    getRowKey: (index) => {
      const firstTile = tiles[index * columnCount]
      return firstTile === 'parent' ? firstTile : (firstTile?.id ?? '')
    },
    bodyRef: gridRef,
  })

  function renderTile(tile: FileRow | 'parent'): ReactElement {
    if (tile === 'parent') {
      return (
        <div key="parent" role="listitem" className={`${styles.tile} ${styles.directory}`}>
          <button
            type="button"
            className={styles.open}
            aria-label={t('parentFolder')}
            title={t('parentFolder')}
            onClick={onOpenParent}
          >
            <FolderUp size={40} className={styles.icon} aria-hidden />
            <span className={styles.name}>..</span>
            <span className={styles.meta}> </span>
          </button>
        </div>
      )
    }
    const item = tile.original
    const isSelected = tile.getIsSelected()
    return (
      <div
        key={tile.id}
        role="listitem"
        data-row-id={tile.id}
        data-selected={isSelected ? '' : undefined}
        className={[styles.tile, item.kind === 'directory' ? styles.directory : '']
          .filter(Boolean)
          .join(' ')}
      >
        <button type="button" className={styles.open} onClick={() => onOpen(item)}>
          <FileIcon entry={item} size={40} className={styles.icon} />
          <span className={styles.name}>{item.name}</span>
          {isLocationShown ? (
            <span className={styles.location} title={getItemLocation(item)}>
              {getItemLocation(item)}
            </span>
          ) : null}
          <span className={styles.meta}>{item.kind === 'file' ? formatSize(item.size) : ' '}</span>
        </button>
        <Checkbox
          className={styles.check}
          label={t('selectEntry', item.name)}
          checked={isSelected}
          onCheckedChange={(checked, event) => toggleRowSelected(tile, checked, event)}
        />
        {item.isSymlink ? (
          <Link2 size={14} className={styles.symlink} aria-label={t('symlink')} />
        ) : null}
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
    )
  }

  return (
    <>
      <div
        ref={gridRef}
        role="list"
        className={styles.grid}
        style={{
          paddingTop: `calc(var(--grid-padding) + ${paddingTop}px)`,
          paddingBottom: `calc(var(--grid-padding) + ${paddingBottom}px)`,
        }}
      >
        {indexes.map((rowIndex) => (
          <div
            key={virtualizer.options.getItemKey(rowIndex)}
            ref={virtualizer.measureElement}
            data-index={rowIndex}
            className={styles.row}
          >
            {tiles.slice(rowIndex * columnCount, (rowIndex + 1) * columnCount).map(renderTile)}
          </div>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>
          <FolderOpen size={20} aria-hidden />
          {emptyMessage}
        </p>
      ) : null}
    </>
  )
}
