import { Link2 } from 'lucide-react'
import type { ReactElement } from 'react'
import { Checkbox } from '../components/Checkbox.tsx'
import { formatSize } from '../format.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { FileIcon } from './FileIcon.tsx'
import type { FileViewProps } from './FileList.tsx'
import styles from './FileGrid.module.css'

/** 以图标网格显示文件夹里的条目，每格显示图标、名称和文件大小。 */
export function FileGrid({
  entries,
  selectedNames,
  onSelectionChange,
  onOpen,
}: FileViewProps): ReactElement {
  const t = useTranslate()

  function handleCheckedChange(name: string, checked: boolean): void {
    const next = new Set(selectedNames)
    if (checked) {
      next.add(name)
    } else {
      next.delete(name)
    }
    onSelectionChange(next)
  }

  return (
    <ul className={styles.grid}>
      {entries.map((entry) => {
        const isSelected = selectedNames.has(entry.name)
        return (
          <li
            key={entry.name}
            data-selected={isSelected ? '' : undefined}
            className={[styles.tile, entry.kind === 'directory' ? styles.directory : '']
              .filter(Boolean)
              .join(' ')}
          >
            <button type="button" className={styles.open} onClick={() => onOpen(entry)}>
              <FileIcon entry={entry} size={40} className={styles.icon} />
              <span className={styles.name}>{entry.name}</span>
              <span className={styles.meta}>
                {entry.kind === 'file' ? formatSize(entry.size) : ' '}
              </span>
            </button>
            <Checkbox
              className={styles.check}
              label={t('selectEntry', entry.name)}
              checked={isSelected}
              onCheckedChange={(checked) => handleCheckedChange(entry.name, checked)}
            />
            {entry.isSymlink ? (
              <Link2 size={14} className={styles.symlink} aria-label={t('symlink')} />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
