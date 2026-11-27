import { Menu } from '@base-ui/react/menu'
import type { ReactElement } from 'react'
import { MenuEntries } from './MenuEntries.tsx'
import type { MenuEntry } from './menu-entry.ts'
import styles from './Menu.module.css'

/** DropdownMenu 的参数。 */
export interface DropdownMenuProps {
  /** 打开菜单的按钮，通常是 Button 或 IconButton 元素。 */
  trigger: ReactElement
  entries: readonly MenuEntry[]
  /** 菜单相对按钮的对齐方式。默认 start。 */
  align?: 'start' | 'end'
}

/** 显示点击按钮后弹出的操作菜单。 */
export function DropdownMenu({
  trigger,
  entries,
  align = 'start',
}: DropdownMenuProps): ReactElement {
  return (
    <Menu.Root>
      <Menu.Trigger render={trigger} />
      <Menu.Portal>
        <Menu.Positioner className={styles.positioner} sideOffset={8} align={align}>
          <MenuEntries entries={entries} />
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
