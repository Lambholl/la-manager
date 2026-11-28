import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Check, Minus } from 'lucide-react'
import type { ReactElement } from 'react'
import styles from './Checkbox.module.css'

/** Checkbox 的参数。 */
export interface CheckboxProps {
  checked: boolean
  /** 部分选中，如全选框在只选中部分条目时。默认 false。 */
  indeterminate?: boolean
  disabled?: boolean
  /** 无障碍名称；复选框旁边没有可见的文字时必填。 */
  label?: string
  /** 用户点击或按空格切换时触发；event 是触发切换的原生事件，可以读取 Shift 等修饰键。 */
  onCheckedChange: (checked: boolean, event: Event) => void
  className?: string | undefined
}

/** 显示凹陷的复选框，选中时填充强调色。 */
export function Checkbox({
  checked,
  indeterminate = false,
  disabled,
  label,
  onCheckedChange,
  className,
}: CheckboxProps): ReactElement {
  return (
    <BaseCheckbox.Root
      checked={checked}
      indeterminate={indeterminate}
      disabled={disabled}
      aria-label={label}
      onCheckedChange={(checked, details) => onCheckedChange(checked, details.event)}
      className={[styles.root, className].filter(Boolean).join(' ')}
    >
      <BaseCheckbox.Indicator className={styles.indicator}>
        {indeterminate ? (
          <Minus size={14} strokeWidth={3} aria-hidden />
        ) : (
          <Check size={14} strokeWidth={3} aria-hidden />
        )}
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  )
}
