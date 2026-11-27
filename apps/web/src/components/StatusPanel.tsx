import { CircleExclamationPoint, RotateCw } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTranslate } from '../i18n/translate-context.ts'
import { Button } from './Button.tsx'
import { ProgressBar } from './ProgressBar.tsx'
import styles from './StatusPanel.module.css'

/** StatusPanel 的参数。 */
export type StatusPanelProps =
  | { status: 'loading' }
  | {
      status: 'error'
      /** 什么没有加载出来，如“无法加载这个文件夹”。 */
      title: string
      /** 失败的原因，通常来自 getErrorMessage。 */
      detail: string
      onRetry: () => void
    }

/** 内容还没有加载出来时，显示正在加载或加载失败的提示；失败时可以重试。 */
export function StatusPanel(props: StatusPanelProps): ReactElement {
  const t = useTranslate()
  if (props.status === 'loading') {
    return (
      <div className={styles.status} role="status">
        <ProgressBar value={null} label={t('loading')} className={styles.progress} />
        <p>{t('loading')}</p>
      </div>
    )
  }
  return (
    <div className={`${styles.status} ${styles.error}`} role="alert">
      <span className={styles.icon}>
        <CircleExclamationPoint size={28} aria-hidden />
      </span>
      <p className={styles.message}>{props.title}</p>
      <p>{props.detail}</p>
      <Button icon={<RotateCw size={16} aria-hidden />} onClick={props.onRetry}>
        {t('retry')}
      </Button>
    </div>
  )
}
