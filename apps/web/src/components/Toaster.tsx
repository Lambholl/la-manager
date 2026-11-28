import { Toast } from '@base-ui/react/toast'
import { X } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTranslate } from '../i18n/translate-context.ts'
import { Button } from './Button.tsx'
import { IconButton } from './IconButton.tsx'
import styles from './Toaster.module.css'

/**
 * 在页面底部显示 `Toast.useToastManager().add()` 加入的提示。放在 Toast.Provider 之内。
 * 提示的 type 为 `error` 时标题用危险色；传了 `actionProps` 时在关闭按钮前显示一个操作按钮。
 */
export function Toaster(): ReactElement {
  const { toasts } = Toast.useToastManager()
  const t = useTranslate()
  return (
    <Toast.Portal>
      <Toast.Viewport className={styles.viewport}>
        {toasts.map((toast) => (
          <Toast.Root key={toast.id} toast={toast} className={styles.toast}>
            <div className={styles.content}>
              <Toast.Title className={styles.title} />
              <Toast.Description className={styles.description} />
            </div>
            {toast.actionProps === undefined ? null : (
              <Toast.Action render={<Button size="small" />} />
            )}
            <Toast.Close
              render={<IconButton size="small" icon={<X size={16} />} label={t('close')} />}
            />
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  )
}
