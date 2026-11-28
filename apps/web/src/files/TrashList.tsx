import type { TrashItem } from '@la-manager/shared'
import { RotateCcw, Trash2 } from 'lucide-react'
import type { ReactElement } from 'react'
import { IconButton } from '../components/IconButton.tsx'
import { formatDateTime, formatSize } from '../format.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { FileIcon } from './FileIcon.tsx'
import styles from './TrashList.module.css'

/** TrashList 的参数。 */
export interface TrashListProps {
  /** 按显示顺序。 */
  items: readonly TrashItem[]
  onRestore: (item: TrashItem) => void
  onPurge: (item: TrashItem) => void
}

function getOriginalLocation(item: TrashItem): string {
  const separatorIndex = item.path.lastIndexOf('/')
  return separatorIndex === -1 ? '/' : `/${item.path.slice(0, separatorIndex)}`
}

/** 以表格列出回收站里的项：名称、原位置、删除时间和大小，每行有还原和彻底删除按钮。 */
export function TrashList({ items, onRestore, onPurge }: TrashListProps): ReactElement {
  const t = useTranslate()
  return (
    <div role="table" className={styles.table}>
      <div role="row" className={`${styles.row} ${styles.header}`}>
        <div role="columnheader">{t('columnName')}</div>
        <div role="columnheader" className={styles.location}>
          {t('columnLocation')}
        </div>
        <div role="columnheader" className={styles.numeric}>
          {t('columnDeleted')}
        </div>
        <div role="columnheader" className={styles.numeric}>
          {t('columnSize')}
        </div>
        <div role="columnheader" className="visually-hidden">
          {t('moreActions')}
        </div>
      </div>
      {items.map((item) => {
        const location = getOriginalLocation(item)
        const deletedAt = formatDateTime(item.deletedAtMs)
        return (
          <div key={item.id} role="row" className={styles.row}>
            <div role="cell" className={styles.name}>
              <FileIcon
                entry={item}
                className={item.kind === 'directory' ? styles.directory : ''}
              />
              <span className={styles.text}>
                <span className={styles.label} title={item.name}>
                  {item.name}
                </span>
                <span className={styles.details}>{`${location} · ${deletedAt}`}</span>
              </span>
            </div>
            <div role="cell" className={styles.location} title={location}>
              {location}
            </div>
            <div role="cell" className={styles.numeric}>
              {deletedAt}
            </div>
            <div role="cell" className={styles.numeric}>
              {item.kind === 'file' ? formatSize(item.size) : ''}
            </div>
            <div role="cell" className={styles.actions}>
              <IconButton
                size="small"
                icon={<RotateCcw size={16} />}
                label={t('restore')}
                onClick={() => onRestore(item)}
              />
              <IconButton
                size="small"
                variant="danger"
                icon={<Trash2 size={16} />}
                label={t('deletePermanently')}
                onClick={() => onPurge(item)}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
