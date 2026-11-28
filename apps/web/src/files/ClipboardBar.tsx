import { ClipboardPaste, X } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './ClipboardBar.module.css'
import type { FileClipboard } from './clipboard-context.ts'

/** ClipboardBar 的参数。 */
export interface ClipboardBarProps {
  clipboard: FileClipboard
  /** 传入时显示“粘贴到这里”按钮，点击时触发。 */
  onPaste?: (() => void) | undefined
  onClear: () => void
}

/** 显示剪切或复制了多少项，以及粘贴和清空剪贴板的按钮。 */
export function ClipboardBar({ clipboard, onPaste, onClear }: ClipboardBarProps): ReactElement {
  const t = useTranslate()
  const count = clipboard.items.length
  return (
    <div className={styles.bar}>
      <IconButton
        size="small"
        icon={<X size={16} />}
        label={t('clearClipboard')}
        onClick={onClear}
      />
      <span className={styles.count} aria-live="polite">
        {clipboard.mode === 'cut' ? t('clipboardCut', count) : t('clipboardCopied', count)}
      </span>
      {onPaste === undefined ? null : (
        <Button
          size="small"
          variant="primary"
          icon={<ClipboardPaste size={16} aria-hidden />}
          onClick={onPaste}
        >
          {t('pasteHere')}
        </Button>
      )}
    </div>
  )
}
