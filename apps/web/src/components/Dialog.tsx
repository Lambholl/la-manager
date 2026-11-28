import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import type { ReactElement, ReactNode, RefObject } from 'react'
import styles from './Dialog.module.css'

/** Dialog 的参数。 */
export interface DialogProps {
  open: boolean
  /** 点击按钮、按 Esc 或点遮罩关闭时以 false 触发。 */
  onOpenChange: (open: boolean) => void
  title: string
  description?: string | undefined
  children?: ReactNode
  /** 底部的按钮，主操作放在最后。 */
  actions: ReactNode
  /** 打开时聚焦的元素，如输入框；传函数时在聚焦前调用，返回要聚焦的元素。不传时按 Base UI 的默认方式聚焦。 */
  initialFocus?: RefObject<HTMLElement | null> | (() => HTMLElement | null) | undefined
}

/** 显示居中的模态对话框。 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  initialFocus,
}: DialogProps): ReactElement {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={styles.backdrop} />
        <BaseDialog.Viewport className={styles.viewport}>
          <BaseDialog.Popup className={styles.popup} initialFocus={initialFocus}>
            <BaseDialog.Title className={styles.title}>{title}</BaseDialog.Title>
            {description === undefined ? null : (
              <BaseDialog.Description className={styles.description}>
                {description}
              </BaseDialog.Description>
            )}
            {children}
            <div className={styles.actions}>{actions}</div>
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
