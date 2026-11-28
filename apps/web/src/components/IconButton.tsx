import { Tooltip } from '@base-ui/react/tooltip'
import type { ReactElement, ReactNode } from 'react'
import type { ButtonProps } from './Button.tsx'
import { Button } from './Button.tsx'
import buttonStyles from './Button.module.css'
import styles from './Tooltip.module.css'

/** IconButton 的参数。 */
export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'icon'> {
  icon: ReactNode
  /** 按钮的无障碍名称，也显示在悬停提示里。 */
  label: string
}

/**
 * 显示只有图标的圆形按钮，悬停或键盘聚焦时提示 label。
 * 可以作为 Base UI 组件的 `render` 元素。
 */
export function IconButton({ icon, label, className, ...props }: IconButtonProps): ReactElement {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <Button
            {...props}
            aria-label={label}
            icon={icon}
            className={[buttonStyles.icon, className].filter(Boolean).join(' ')}
          />
        }
      />
      <Tooltip.Portal>
        <Tooltip.Positioner className={styles.positioner} sideOffset={8}>
          <Tooltip.Popup className={styles.popup}>{label}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
