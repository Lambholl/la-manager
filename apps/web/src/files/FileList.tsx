import type { Entry } from '@la-manager/shared'
import { ArrowDown, ArrowUp, FolderOpen, FolderUp, Link2 } from 'lucide-react'
import type { ReactElement } from 'react'
import { Checkbox } from '../components/Checkbox.tsx'
import { formatDateTime, formatSize } from '../format.ts'
import type { MessageKey } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { FileIcon } from './FileIcon.tsx'
import styles from './FileList.module.css'

/** 排序依据。 */
export type SortKey = 'name' | 'size' | 'modified'

/** 当前的排序方式。 */
export interface SortState {
  key: SortKey
  direction: 'ascending' | 'descending'
}

/** FileList 和 FileGrid 共用的参数。 */
export interface FileViewProps {
  /** 按显示顺序排好的条目。 */
  entries: readonly Entry[]
  selectedNames: ReadonlySet<string>
  /** 勾选或取消勾选条目时以新的选中集合触发。 */
  onSelectionChange: (selectedNames: ReadonlySet<string>) => void
  /** 点击条目名称时触发。 */
  onOpen: (entry: Entry) => void
  /** 传入时在最前面显示 `..`，点击时触发；在根目录本身时不传。 */
  onOpenParent?: (() => void) | undefined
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

function toggleName(names: ReadonlySet<string>, name: string, checked: boolean): Set<string> {
  const next = new Set(names)
  if (checked) {
    next.add(name)
  } else {
    next.delete(name)
  }
  return next
}

/**
 * 以表格显示文件夹里的条目：复选框、图标和名称、大小、修改时间，列标题可以排序。
 * 文件夹为空时在表格里显示提示。
 */
export function FileList({
  entries,
  selectedNames,
  onSelectionChange,
  onOpen,
  onOpenParent,
  sort,
  onSortChange,
}: FileListProps): ReactElement {
  const t = useTranslate()
  const selectedCount = entries.filter((entry) => selectedNames.has(entry.name)).length

  function renderSortButton(key: SortKey): ReactElement {
    const isActive = sort.key === key
    const Arrow = sort.direction === 'ascending' ? ArrowUp : ArrowDown
    return (
      <button
        type="button"
        className={styles.sortButton}
        data-active={isActive ? '' : undefined}
        onClick={() =>
          onSortChange({
            key,
            direction: isActive && sort.direction === 'ascending' ? 'descending' : 'ascending',
          })
        }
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
    <div role="table" className={styles.table}>
      <div role="rowgroup" className={styles.headerGroup}>
        <div role="row" className={`${styles.row} ${styles.header}`}>
          <div role="columnheader" className={`${styles.cell} ${styles.checkCell}`}>
            <Checkbox
              label={t('selectAll')}
              checked={entries.length > 0 && selectedCount === entries.length}
              indeterminate={selectedCount > 0 && selectedCount < entries.length}
              disabled={entries.length === 0}
              onCheckedChange={(checked) =>
                onSelectionChange(new Set(checked ? entries.map((entry) => entry.name) : []))
              }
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
      <div role="rowgroup" className={styles.body}>
        {onOpenParent === undefined ? null : (
          <div role="row" className={styles.row}>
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
        {entries.length === 0 ? (
          <div role="row" className={`${styles.row} ${styles.emptyRow}`}>
            <div role="cell" aria-colspan={4} className={styles.empty}>
              <FolderOpen size={20} aria-hidden />
              {t('folderEmpty')}
            </div>
          </div>
        ) : null}
        {entries.map((entry) => {
          const isSelected = selectedNames.has(entry.name)
          const size = entry.kind === 'file' ? formatSize(entry.size) : ''
          const modified = formatDateTime(entry.modifiedAtMs)
          return (
            <div key={entry.name} role="row" aria-selected={isSelected} className={styles.row}>
              <div role="cell" className={`${styles.cell} ${styles.checkCell}`}>
                <Checkbox
                  label={t('selectEntry', entry.name)}
                  checked={isSelected}
                  onCheckedChange={(checked) =>
                    onSelectionChange(toggleName(selectedNames, entry.name, checked))
                  }
                />
              </div>
              <div role="cell" className={styles.cell}>
                <button
                  type="button"
                  className={[styles.name, entry.kind === 'directory' ? styles.directory : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onOpen(entry)}
                >
                  <FileIcon entry={entry} />
                  <span className={styles.text}>
                    <span className={styles.label}>{entry.name}</span>
                    <span className={styles.details}>
                      {size === '' ? modified : `${modified} · ${size}`}
                    </span>
                  </span>
                  {entry.isSymlink ? (
                    <Link2 size={14} className={styles.symlink} aria-label={t('symlink')} />
                  ) : null}
                </button>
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
