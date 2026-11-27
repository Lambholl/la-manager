import type { LucideIcon } from 'lucide-react'

/** 菜单里的一项：可点的操作，或分隔线。 */
export type MenuEntry =
  | {
      readonly kind: 'item'
      /** 在同一个菜单里唯一。 */
      readonly key: string
      readonly label: string
      readonly icon?: LucideIcon
      /** 删除等不可撤销的操作，用危险色显示。默认 false。 */
      readonly isDanger?: boolean
      readonly disabled?: boolean
      /** 点击或按回车选中这一项时触发，之后菜单关闭。 */
      readonly onSelect: () => void
    }
  | { readonly kind: 'separator'; readonly key: string }
