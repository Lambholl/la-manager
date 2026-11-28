import { ChevronDown, ChevronUp, X } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { ProgressBar } from '../components/ProgressBar.tsx'
import { formatSize } from '../format.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './UploadPanel.module.css'

/** 一个文件的上传状态。 */
export interface UploadItem {
  /** 在列表里唯一。 */
  id: string
  /** 相对上传目标文件夹的路径，上传文件夹时包含子文件夹。 */
  name: string
  /** skipped：目标已有同名文件，选了跳过。 */
  status: 'queued' | 'uploading' | 'done' | 'skipped' | 'failed' | 'canceled'
  /** 已发送的字节数。 */
  sentBytes: number
  totalBytes: number
  /** status 为 failed 时的原因。 */
  errorMessage?: string | undefined
}

/** UploadPanel 的参数。 */
export interface UploadPanelProps {
  items: readonly UploadItem[]
  /** 为 true 时只显示标题行。 */
  isCollapsed: boolean
  onCollapsedChange: (isCollapsed: boolean) => void
  /** 点某一项的取消按钮时触发；只有等待中和上传中的项有取消按钮。 */
  onCancel: (id: string) => void
  /** 点“全部取消”时触发；没有等待中或上传中的项时不显示这个按钮。 */
  onCancelAll: () => void
  /** 点关闭按钮时触发；还有等待中或上传中的项时不显示这个按钮。 */
  onClose: () => void
}

function isActive(item: UploadItem): boolean {
  return item.status === 'queued' || item.status === 'uploading'
}

/** 显示上传队列：每个文件的进度和状态，可以逐个或全部取消，可以收起成标题行。 */
export function UploadPanel({
  items,
  isCollapsed,
  onCollapsedChange,
  onCancel,
  onCancelAll,
  onClose,
}: UploadPanelProps): ReactElement {
  const t = useTranslate()
  const doneCount = items.filter((item) => item.status === 'done').length
  const hasActive = items.some(isActive)

  function describe(item: UploadItem): string {
    switch (item.status) {
      case 'queued':
        return t('uploadQueued')
      case 'uploading':
        return `${formatSize(item.sentBytes)} / ${formatSize(item.totalBytes)}`
      case 'done':
        return t('uploadDone')
      case 'skipped':
        return t('uploadSkipped')
      case 'failed':
        return item.errorMessage === undefined
          ? t('uploadFailed')
          : t('uploadFailedReason', item.errorMessage)
      case 'canceled':
        return t('uploadCanceled')
    }
  }

  return (
    <section className={styles.panel} aria-label={t('uploadPanelTitle')}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          {t('uploadPanelTitle')}{' '}
          <span className={styles.summary}>{t('uploadSummary', doneCount, items.length)}</span>
        </h2>
        {hasActive ? (
          <Button size="small" onClick={onCancelAll}>
            {t('cancelAllUploads')}
          </Button>
        ) : null}
        <IconButton
          size="small"
          icon={isCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          label={isCollapsed ? t('expandUploadPanel') : t('collapseUploadPanel')}
          aria-expanded={!isCollapsed}
          onClick={() => onCollapsedChange(!isCollapsed)}
        />
        {hasActive ? null : (
          <IconButton size="small" icon={<X size={16} />} label={t('close')} onClick={onClose} />
        )}
      </header>
      {isCollapsed ? null : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li
              key={item.id}
              className={[styles.item, item.status === 'failed' ? styles.failed : '']
                .filter(Boolean)
                .join(' ')}
            >
              <span className={styles.name} title={item.name}>
                {item.name}
              </span>
              {item.status === 'uploading' ? (
                <ProgressBar
                  className={styles.progress}
                  label={item.name}
                  value={item.totalBytes === 0 ? 100 : (item.sentBytes / item.totalBytes) * 100}
                />
              ) : null}
              <span className={styles.state}>{describe(item)}</span>
              {isActive(item) ? (
                <IconButton
                  className={styles.cancel}
                  size="small"
                  icon={<X size={16} />}
                  label={t('cancelUpload', item.name)}
                  onClick={() => onCancel(item.id)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
