import { Menu } from '@base-ui/react/menu'
import { Check } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import styles from './Menu.module.css'

/** ChoiceMenu 里的一个选项。 */
export interface ChoiceMenuOption<TValue extends string> {
  value: TValue
  label: string
  icon?: LucideIcon | undefined
}

/** ChoiceMenu 的参数。 */
export interface ChoiceMenuProps<TValue extends string> {
  /** 打开菜单的按钮，通常是 Button 或 IconButton 元素。 */
  trigger: ReactElement
  /** 选项组的无障碍名称。 */
  label: string
  value: TValue
  options: readonly ChoiceMenuOption<TValue>[]
  /** 选中另一个选项时触发，之后菜单关闭。 */
  onValueChange: (value: TValue) => void
  /** 菜单相对按钮的对齐方式。默认 start。 */
  align?: 'start' | 'end'
}

/** 显示点击按钮后弹出的单选菜单，当前选中的选项后面带勾。 */
export function ChoiceMenu<TValue extends string>({
  trigger,
  label,
  value,
  options,
  onValueChange,
  align = 'start',
}: ChoiceMenuProps<TValue>): ReactElement {
  return (
    <Menu.Root>
      <Menu.Trigger render={trigger} />
      <Menu.Portal>
        <Menu.Positioner className={styles.positioner} sideOffset={8} align={align}>
          <Menu.Popup className={styles.popup}>
            <Menu.RadioGroup
              aria-label={label}
              value={value}
              onValueChange={(next: TValue) => onValueChange(next)}
            >
              {options.map((option) => (
                <Menu.RadioItem
                  key={option.value}
                  value={option.value}
                  closeOnClick
                  className={styles.item}
                >
                  {option.icon === undefined ? null : <option.icon size={16} aria-hidden />}
                  <span className={styles.label}>{option.label}</span>
                  <Menu.RadioItemIndicator className={styles.indicator}>
                    <Check size={16} aria-hidden />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
