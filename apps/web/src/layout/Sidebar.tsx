import type { RootsResponse } from '@la-manager/shared'
import { HardDrive, Trash } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './Sidebar.module.css'

/** 侧栏能切换到的页面。 */
export type SidebarPage = 'files' | 'trash'

/** Sidebar 的参数。 */
export interface SidebarProps {
  roots: RootsResponse['roots']
  page: SidebarPage
  /** page 为 files 时高亮的根目录。 */
  currentRoot: string | null
  onSelectRoot: (rootName: string) => void
  /** 传入时显示回收站入口，点击时触发。 */
  onOpenTrash?: (() => void) | undefined
}

/** 显示根目录列表和回收站入口。 */
export function Sidebar({
  roots,
  page,
  currentRoot,
  onSelectRoot,
  onOpenTrash,
}: SidebarProps): ReactElement {
  const t = useTranslate()
  return (
    <div className={styles.sidebar}>
      <nav className={styles.section} aria-label={t('roots')}>
        <h2 className={styles.heading}>{t('roots')}</h2>
        <ul className={styles.list}>
          {roots.map((root) => (
            <li key={root.name}>
              <button
                type="button"
                className={styles.item}
                aria-current={page === 'files' && root.name === currentRoot ? 'page' : undefined}
                onClick={() => onSelectRoot(root.name)}
              >
                <HardDrive size={18} aria-hidden />
                <span className={styles.label}>{root.name}</span>
                {root.isPublic ? <span className={styles.badge}>{t('publicRoot')}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {onOpenTrash === undefined ? null : (
        <ul className={`${styles.list} ${styles.footer}`}>
          <li>
            <button
              type="button"
              className={styles.item}
              aria-current={page === 'trash' ? 'page' : undefined}
              onClick={onOpenTrash}
            >
              <Trash size={18} aria-hidden />
              <span className={styles.label}>{t('trash')}</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
