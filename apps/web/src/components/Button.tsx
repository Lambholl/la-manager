import type { ButtonHTMLAttributes, ReactElement, ReactNode, Ref } from 'react'
import styles from './Button.module.css'

/** Button 的外观：default 为凸起的普通按钮，primary 用强调色填充，danger 用危险色文字。 */
export type ButtonVariant = 'default' | 'primary' | 'danger'

/** Button 的参数，其余属性原样传给 `<button>`。 */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 默认 default。 */
  variant?: ButtonVariant
  /** 默认 medium；small 用于工具栏和对话框以外的紧凑位置。 */
  size?: 'medium' | 'small'
  /** 显示在文字前的图标。 */
  icon?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

/** 显示带文字的按钮。可以作为 Base UI 组件的 `render` 元素。 */
export function Button({
  variant = 'default',
  size = 'medium',
  icon,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps): ReactElement {
  const classNames = [
    styles.button,
    variant === 'default' ? undefined : styles[variant],
    size === 'small' ? styles.small : undefined,
    className,
  ]
  return (
    <button type={type} className={classNames.filter(Boolean).join(' ')} {...props}>
      {icon}
      {children}
    </button>
  )
}
