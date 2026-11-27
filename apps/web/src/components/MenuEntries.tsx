import { Menu } from '@base-ui/react/menu'
import type { ReactElement } from 'react'
import type { MenuEntry } from './menu-entry.ts'
import styles from './Menu.module.css'

/** MenuEntries 的参数。 */
export interface MenuEntriesProps {
  entries: readonly MenuEntry[]
}

/** 显示菜单弹出层和其中的各项，放在 DropdownMenu 或 ContextMenu 的 Positioner 里。 */
export function MenuEntries({ entries }: MenuEntriesProps): ReactElement {
  return (
    <Menu.Popup className={styles.popup}>
      {entries.map((entry) =>
        entry.kind === 'separator' ? (
          <Menu.Separator key={entry.key} className={styles.separator} />
        ) : (
          <Menu.Item
            key={entry.key}
            disabled={entry.disabled}
            onClick={() => entry.onSelect()}
            className={[styles.item, entry.isDanger === true ? styles.danger : undefined]
              .filter(Boolean)
              .join(' ')}
          >
            {entry.icon === undefined ? null : <entry.icon size={16} aria-hidden />}
            {entry.label}
          </Menu.Item>
        ),
      )}
    </Menu.Popup>
  )
}
