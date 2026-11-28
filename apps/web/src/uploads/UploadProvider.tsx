import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { getErrorMessage } from '../api/error-message.ts'
import { ConflictDialog } from '../files/ConflictDialog.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { UploadPanel } from '../transfers/UploadPanel.tsx'
import type { UploadItem } from '../transfers/UploadPanel.tsx'
import { uploadQueueContext } from './upload-context.ts'
import type { UploadQueue } from './upload-queue.ts'
import styles from './UploadProvider.module.css'

/** UploadProvider 的参数。 */
export interface UploadProviderProps {
  queue: UploadQueue
  children: ReactNode
}

/**
 * 向 children 提供上传队列；队列里有文件时在窗口右下角显示上传面板，队列遇到同名文件时显示询问对话框。
 * 还有等待中或上传中的文件时，关闭或刷新页面前由浏览器确认。
 */
export function UploadProvider({ queue, children }: UploadProviderProps): ReactElement {
  const t = useTranslate()
  const { items: queued, conflict } = useSyncExternalStore(queue.subscribe, queue.getSnapshot)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const hasActive = queued.some((item) => item.status === 'queued' || item.status === 'uploading')

  useEffect(() => {
    if (!hasActive) {
      return
    }
    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasActive])

  // 失败原因在显示时才转成文字，切换界面语言后跟着变。
  const items = queued.map(({ error, ...item }): UploadItem =>
    error === undefined ? item : { ...item, errorMessage: getErrorMessage(t, error) },
  )

  return (
    <uploadQueueContext.Provider value={queue}>
      {children}
      {items.length === 0 ? null : (
        <div className={styles.dock}>
          <UploadPanel
            items={items}
            isCollapsed={isCollapsed}
            onCollapsedChange={setIsCollapsed}
            onCancel={(id) => queue.cancel(id)}
            onCancelAll={() => queue.cancelAll()}
            onClose={() => queue.clearFinished()}
          />
        </div>
      )}
      {conflict === null ? null : (
        <ConflictDialog
          key={conflict.key}
          open
          name={conflict.name}
          remainingCount={conflict.hasRemaining ? null : 0}
          onResolve={(resolution, isAppliedToRemaining) =>
            queue.resolveConflict({ resolution, isAppliedToRemaining })
          }
        />
      )}
    </uploadQueueContext.Provider>
  )
}
