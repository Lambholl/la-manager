import { useId } from 'react'
import type { InputHTMLAttributes, ReactElement, ReactNode, Ref } from 'react'
import styles from './TextField.module.css'

/** TextField 的参数，其余属性原样传给 `<input>`。 */
export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** 为 true 时不显示 label，只作为无障碍名称。 */
  isLabelHidden?: boolean
  /** 显示在输入框内左侧的图标。 */
  icon?: ReactNode
  ref?: Ref<HTMLInputElement>
}

/** 显示带标签的凹陷单行输入框。 */
export function TextField({
  label,
  isLabelHidden = false,
  icon,
  id,
  className,
  ...props
}: TextFieldProps): ReactElement {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={inputId} className={isLabelHidden ? 'visually-hidden' : styles.label}>
        {label}
      </label>
      <div className={styles.control}>
        {icon}
        <input id={inputId} className={styles.input} {...props} />
      </div>
    </div>
  )
}
