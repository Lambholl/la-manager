import type { RootsResponse } from '@la-manager/shared'
import { HardDrive, LogIn, Settings, Trash } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './Sidebar.module.css'

/** 侧栏能切换到的页面。 */
export type SidebarPage = 'files' | 'trash' | 'settings'

/** Sidebar 的参数。 */
export interface SidebarProps {
  roots: RootsResponse['roots']
  page: SidebarPage
  /** page 为 files 时高亮的根目录。 */
  currentRoot: string | null
  /** 为 false 时不显示回收站入口。默认 true。 */
  canOpenTrash?: boolean
  onSelectRoot: (rootName: string) => void
  onSelectPage: (page: Exclude<SidebarPage, 'files'>) => void
  /** 传入时显示登录入口，点击时触发。 */
  onLogIn?: (() => void) | undefined
}

/** 显示应用名、根目录列表，以及回收站、设置和登录的入口。 */
export function Sidebar({
  roots,
  page,
  currentRoot,
  canOpenTrash = true,
  onSelectRoot,
  onSelectPage,
  onLogIn,
}: SidebarProps): ReactElement {
  const t = useTranslate()
  return (
    <div className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.logo} aria-hidden>
          λ
        </span>
        manager
      </div>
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
      <ul className={`${styles.list} ${styles.footer}`}>
        {canOpenTrash ? (
          <li>
            <button
              type="button"
              className={styles.item}
              aria-current={page === 'trash' ? 'page' : undefined}
              onClick={() => onSelectPage('trash')}
            >
              <Trash size={18} aria-hidden />
              <span className={styles.label}>{t('trash')}</span>
            </button>
          </li>
        ) : null}
        <li>
          <button
            type="button"
            className={styles.item}
            aria-current={page === 'settings' ? 'page' : undefined}
            onClick={() => onSelectPage('settings')}
          >
            <Settings size={18} aria-hidden />
            <span className={styles.label}>{t('settings')}</span>
          </button>
        </li>
        {onLogIn === undefined ? null : (
          <li>
            <button type="button" className={styles.item} onClick={onLogIn}>
              <LogIn size={18} aria-hidden />
              <span className={styles.label}>{t('logIn')}</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}
