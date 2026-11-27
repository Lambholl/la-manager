import { CircleExclamationPoint, FolderOpen, RotateCw } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { ProgressBar } from '../components/ProgressBar.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './FolderStatus.module.css'

/** FolderStatus 的参数。 */
export type FolderStatusProps =
  | { status: 'loading' }
  | { status: 'empty' }
  | {
      status: 'error'
      /** 后端返回的错误码，显示在提示下面。 */
      errorCode: string
      onRetry: () => void
    }

/** 文件夹没有条目可显示时，在内容区显示正在加载、文件夹为空或加载失败。 */
export function FolderStatus(props: FolderStatusProps): ReactElement {
  const t = useTranslate()
  if (props.status === 'loading') {
    return (
      <div className={styles.status} role="status">
        <ProgressBar value={null} label={t('folderLoading')} className={styles.progress} />
        <p>{t('folderLoading')}</p>
      </div>
    )
  }
  if (props.status === 'empty') {
    return (
      <div className={styles.status}>
        <span className={styles.icon}>
          <FolderOpen size={28} aria-hidden />
        </span>
        <p className={styles.message}>{t('folderEmpty')}</p>
      </div>
    )
  }
  return (
    <div className={`${styles.status} ${styles.error}`} role="alert">
      <span className={styles.icon}>
        <CircleExclamationPoint size={28} aria-hidden />
      </span>
      <p className={styles.message}>{t('folderLoadFailed')}</p>
      <p className={styles.code}>{t('errorCode', props.errorCode)}</p>
      <Button icon={<RotateCw size={16} aria-hidden />} onClick={props.onRetry}>
        {t('retry')}
      </Button>
    </div>
  )
}
