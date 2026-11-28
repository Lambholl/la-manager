import { Download, Trash, X } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './SelectionBar.module.css'

/** SelectionBar 的参数。 */
export interface SelectionBarProps {
  selectedCount: number
  /** 传入时显示打包下载按钮，点击时触发。 */
  onDownload?: (() => void) | undefined
  /** 传入时显示删除按钮，点击时触发。 */
  onDelete?: (() => void) | undefined
  onClearSelection: () => void
}

/** 显示选中的条目数和取消选择按钮，以及传入了回调的打包下载、删除按钮。 */
export function SelectionBar({
  selectedCount,
  onDownload,
  onDelete,
  onClearSelection,
}: SelectionBarProps): ReactElement {
  const t = useTranslate()
  return (
    <div className={styles.bar}>
      <IconButton
        size="small"
        icon={<X size={16} />}
        label={t('clearSelection')}
        onClick={onClearSelection}
      />
      <span className={styles.count} aria-live="polite">
        {t('selectedCount', selectedCount)}
      </span>
      {onDownload === undefined ? null : (
        <Button size="small" icon={<Download size={16} aria-hidden />} onClick={onDownload}>
          {t('downloadArchive')}
        </Button>
      )}
      {onDelete === undefined ? null : (
        <Button
          size="small"
          variant="danger"
          icon={<Trash size={16} aria-hidden />}
          onClick={onDelete}
        >
          {t('delete')}
        </Button>
      )}
    </div>
  )
}
