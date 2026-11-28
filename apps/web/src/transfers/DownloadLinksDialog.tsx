import { useRef } from 'react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { Dialog } from '../components/Dialog.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './DownloadLinksDialog.module.css'

/** DownloadLinksDialog 的参数。 */
export interface DownloadLinksDialogProps {
  open: boolean
  urls: readonly string[]
  /** 为 true 时说明链接只生成了前面一部分。 */
  isTruncated: boolean
  /** 为 true 时说明这些是不会过期的直链，否则说明链接有有效期。 */
  isPublic: boolean
  /**
   * 点“全部复制”时以全部链接（每行一个）触发。返回 false 表示没能写进剪贴板，
   * 这时对话框选中全部链接，方便用户手动复制。
   */
  onCopy: (text: string) => Promise<boolean>
  /** 点关闭、按 Esc 或点遮罩时触发。 */
  onClose: () => void
}

/** 显示一组下载链接，每行一个，可以一次复制全部。 */
export function DownloadLinksDialog({
  open,
  urls,
  isTruncated,
  isPublic,
  onCopy,
  onClose,
}: DownloadLinksDialogProps): ReactElement {
  const t = useTranslate()
  const textAreaRef = useRef<HTMLTextAreaElement>(null)
  const text = urls.join('\n')

  function handleCopy(): void {
    onCopy(text).then(
      (isCopied) => {
        if (!isCopied) {
          textAreaRef.current?.select()
        }
      },
      () => textAreaRef.current?.select(),
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose()
        }
      }}
      title={t('downloadLinksTitle', urls.length)}
      description={isPublic ? t('downloadLinksPublic') : t('downloadLinksPrivate')}
      actions={
        <>
          <Button onClick={onClose}>{t('close')}</Button>
          <Button variant="primary" onClick={handleCopy}>
            {t('copyAll')}
          </Button>
        </>
      }
    >
      {isTruncated ? <p className={styles.truncated}>{t('downloadLinksTruncated')}</p> : null}
      <textarea
        ref={textAreaRef}
        className={styles.links}
        aria-label={t('downloadLinksTitle', urls.length)}
        value={text}
        rows={Math.min(urls.length, 8)}
        readOnly
        wrap="off"
        spellCheck={false}
        onFocus={(event) => event.currentTarget.select()}
      />
    </Dialog>
  )
}
