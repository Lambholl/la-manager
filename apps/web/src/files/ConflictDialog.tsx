import { useState } from 'react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { Checkbox } from '../components/Checkbox.tsx'
import { Dialog } from '../components/Dialog.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './ConflictDialog.module.css'

/** 目标已有同名条目时的处理方式：覆盖、跳过，或者改名后保留两者。 */
export type ConflictResolution = 'overwrite' | 'skip' | 'rename'

/** ConflictDialog 的参数。 */
export interface ConflictDialogProps {
  open: boolean
  /** 同名条目的名称。 */
  name: string
  /**
   * 这一项之后还有多少个同名条目等待处理；大于 0 时显示“其余也这样处理”的复选框。
   * 为 null 表示还有其他条目等待处理，但不知道其中有多少同名，复选框的文字不带数量。
   */
  remainingCount: number | null
  /** 对话框的说明。默认说目标文件夹里已有同名条目。 */
  description?: string | undefined
  /** 为 false 时“跳过”按钮换成“取消”，选它同样以 skip 触发。默认 true。 */
  canSkip?: boolean | undefined
  /**
   * 选择处理方式时触发。isAppliedToRemaining 为 true 表示其余同名条目也按这个方式处理。
   * 按 Esc 或点遮罩关闭时以 skip 触发。
   */
  onResolve: (resolution: ConflictResolution, isAppliedToRemaining: boolean) => void
}

/** 询问目标里已有的同名条目是覆盖、跳过还是保留两者。 */
export function ConflictDialog({
  open,
  name,
  remainingCount,
  description,
  canSkip = true,
  onResolve,
}: ConflictDialogProps): ReactElement {
  const t = useTranslate()
  const [isAppliedToRemaining, setIsAppliedToRemaining] = useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onResolve('skip', isAppliedToRemaining)
        }
      }}
      title={t('conflictTitle', name)}
      description={description ?? t('conflictDescription')}
      actions={
        <>
          <Button onClick={() => onResolve('skip', isAppliedToRemaining)}>
            {canSkip ? t('conflictSkip') : t('cancel')}
          </Button>
          <Button onClick={() => onResolve('rename', isAppliedToRemaining)}>
            {t('conflictRename')}
          </Button>
          <Button variant="primary" onClick={() => onResolve('overwrite', isAppliedToRemaining)}>
            {t('conflictOverwrite')}
          </Button>
        </>
      }
    >
      {remainingCount === null || remainingCount > 0 ? (
        <label className={styles.applyToRemaining}>
          <Checkbox checked={isAppliedToRemaining} onCheckedChange={setIsAppliedToRemaining} />
          {remainingCount === null
            ? t('conflictApplyToAll')
            : t('conflictApplyToRemaining', remainingCount)}
        </label>
      ) : null}
    </Dialog>
  )
}
