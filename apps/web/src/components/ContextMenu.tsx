import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu'
import type { ReactElement, ReactNode } from 'react'
import { MenuEntries } from './MenuEntries.tsx'
import type { MenuEntry } from './menu-entry.ts'
import styles from './Menu.module.css'

/** ContextMenu 的参数。 */
export interface ContextMenuProps {
  /** 右键或长按时弹出菜单的区域。 */
  children: ReactNode
  entries: readonly MenuEntry[]
  /** 菜单打开或关闭时触发。 */
  onOpenChange?: (open: boolean) => void
  className?: string | undefined
}

/** 在 children 区域上右键（触屏为长按）时，在指针位置弹出操作菜单。 */
export function ContextMenu({
  children,
  entries,
  onOpenChange,
  className,
}: ContextMenuProps): ReactElement {
  return (
    <BaseContextMenu.Root onOpenChange={onOpenChange}>
      <BaseContextMenu.Trigger className={className}>{children}</BaseContextMenu.Trigger>
      <BaseContextMenu.Portal>
        <BaseContextMenu.Positioner className={styles.positioner}>
          <MenuEntries entries={entries} />
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  )
}
