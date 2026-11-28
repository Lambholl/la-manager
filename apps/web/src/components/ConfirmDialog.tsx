import type { ReactElement } from 'react'
import { useTranslate } from '../i18n/translate-context.ts'
import { Button } from './Button.tsx'
import { Dialog } from './Dialog.tsx'

/** ConfirmDialog 的参数。 */
export interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: string | undefined
  /** 确认按钮的文字。 */
  confirmLabel: string
  /** 为 true 时确认按钮用危险色，用于不可撤销的操作。默认 false。 */
  isDanger?: boolean | undefined
  /** 点确认时以 true 触发；点取消、按 Esc 或点遮罩时以 false 触发。 */
  onResolve: (isConfirmed: boolean) => void
}

/** 显示要求确认一项操作的对话框，带取消和确认两个按钮。 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  isDanger = false,
  onResolve,
}: ConfirmDialogProps): ReactElement {
  const t = useTranslate()
  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onResolve(false)
        }
      }}
      title={title}
      description={description}
      actions={
        <>
          <Button onClick={() => onResolve(false)}>{t('cancel')}</Button>
          <Button variant={isDanger ? 'danger' : 'primary'} onClick={() => onResolve(true)}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  )
}
