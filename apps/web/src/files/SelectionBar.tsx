import { Download, Ellipsis, Trash, X } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { DropdownMenu } from '../components/DropdownMenu.tsx'
import { IconButton } from '../components/IconButton.tsx'
import type { MenuEntry } from '../components/menu-entry.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './SelectionBar.module.css'

/** SelectionBar 的参数。 */
export interface SelectionBarProps {
  selectedCount: number
  /** 传入时显示打包下载按钮，点击时触发。 */
  onDownload?: (() => void) | undefined
  /** 传入时显示删除按钮，点击时触发。 */
  onDelete?: (() => void) | undefined
  /** 传入时在最后显示“更多操作”按钮，点开是这些菜单项。 */
  moreEntries?: readonly MenuEntry[] | undefined
  onClearSelection: () => void
}

/** 显示选中的条目数和取消选择按钮，以及传入了回调的打包下载、删除按钮和更多操作菜单。 */
export function SelectionBar({
  selectedCount,
  onDownload,
  onDelete,
  moreEntries,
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
        <Button
          className={styles.labeled}
          size="small"
          icon={<Download size={16} aria-hidden />}
          onClick={onDownload}
        >
          <span className={styles.buttonText}>{t('downloadArchive')}</span>
        </Button>
      )}
      {onDelete === undefined ? null : (
        <Button
          className={styles.labeled}
          size="small"
          variant="danger"
          icon={<Trash size={16} aria-hidden />}
          onClick={onDelete}
        >
          <span className={styles.buttonText}>{t('delete')}</span>
        </Button>
      )}
      {moreEntries === undefined ? null : (
        <DropdownMenu
          align="end"
          trigger={
            <IconButton size="small" icon={<Ellipsis size={16} />} label={t('moreActions')} />
          }
          entries={moreEntries}
        />
      )}
    </div>
  )
}
