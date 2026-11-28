import { useId, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactElement } from 'react'
import { getErrorMessage } from '../api/error-message.ts'
import { Button } from '../components/Button.tsx'
import { Dialog } from '../components/Dialog.tsx'
import { TextField } from '../components/TextField.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './NameDialog.module.css'

/** NameDialog 的参数。 */
export interface NameDialogProps {
  open: boolean
  title: string
  /** 输入框的初始内容。默认为空。 */
  initialName?: string | undefined
  /** 为 true 时打开后只选中最后一个 `.` 之前的部分，方便改名时保留扩展名；否则全选。默认 false。 */
  isExtensionKept?: boolean | undefined
  /** 确认按钮的文字。 */
  confirmLabel: string
  /**
   * 以通过校验的名称触发。返回的 Promise 拒绝时在对话框里显示错误原因，对话框保持打开；
   * 成功后由调用方关闭对话框。
   */
  onSubmit: (name: string) => Promise<void>
  /** 点取消、按 Esc 或点遮罩时以 false 触发。 */
  onOpenChange: (open: boolean) => void
}

function isNameValid(name: string): boolean {
  return name !== '.' && name !== '..' && !name.includes('/')
}

/**
 * 显示输入一个文件或文件夹名称的对话框，打开时聚焦输入框；提交时检查名称不为空、不是 `.` 或 `..`、不含 `/`。
 * 每次打开前由调用方换 `key` 重新挂载，输入内容和错误提示才会重置。
 */
export function NameDialog({
  open,
  title,
  initialName = '',
  isExtensionKept = false,
  confirmLabel,
  onSubmit,
  onOpenChange,
}: NameDialogProps): ReactElement {
  const t = useTranslate()
  const [name, setName] = useState(initialName)
  const [isInvalid, setIsInvalid] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const formId = useId()
  const errorId = useId()

  // 先选中再交给对话框聚焦：浏览器以脚本聚焦输入框时保留已有的选区。
  function selectInitialName(): HTMLInputElement | null {
    const input = inputRef.current
    const dotIndex = initialName.lastIndexOf('.')
    input?.setSelectionRange(0, isExtensionKept && dotIndex > 0 ? dotIndex : initialName.length)
    return input
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    setName(event.target.value)
    setIsInvalid(false)
    setErrorMessage(null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (name === '' || !isNameValid(name)) {
      setIsInvalid(true)
      setErrorMessage(name === '' ? t('nameRequired') : t('nameInvalid'))
      return
    }
    setIsSubmitting(true)
    setErrorMessage(null)
    // 后端的错误（如同名）只显示原因，不标在输入框上。
    onSubmit(name).catch((error: unknown) => {
      setErrorMessage(getErrorMessage(t, error))
      setIsSubmitting(false)
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      initialFocus={selectInitialName}
      actions={
        <>
          <Button onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={isSubmitting}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} noValidate onSubmit={handleSubmit}>
        <TextField
          label={t('entryName')}
          isLabelHidden
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          ref={inputRef}
          isInvalid={isInvalid}
          aria-describedby={errorMessage === null ? undefined : errorId}
          value={name}
          onChange={handleChange}
        />
        {errorMessage === null ? null : (
          <p id={errorId} className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}
      </form>
    </Dialog>
  )
}
