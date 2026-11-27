import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import type { ReactElement, ReactNode } from 'react'
import styles from './SegmentedControl.module.css'

/** SegmentedControl 的一个选项。 */
export interface SegmentedOption<TValue extends string> {
  value: TValue
  label: string
  icon?: ReactNode
  /** 为 true 时只显示图标，label 作为无障碍名称。默认 false。 */
  isIconOnly?: boolean
}

/** SegmentedControl 的参数。 */
export interface SegmentedControlProps<TValue extends string> {
  /** 整组的无障碍名称。 */
  label: string
  value: TValue
  options: readonly SegmentedOption<TValue>[]
  /** 选中另一个选项时触发；再次点击已选中的选项不触发。 */
  onValueChange: (value: TValue) => void
}

/** 显示一组互斥的选项，选中的一项凸起。 */
export function SegmentedControl<TValue extends string>({
  label,
  value,
  options,
  onValueChange,
}: SegmentedControlProps<TValue>): ReactElement {
  function handleValueChange(values: string[]): void {
    const next = options.find((option) => option.value === values[0])
    if (next !== undefined) {
      onValueChange(next.value)
    }
  }

  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      onValueChange={handleValueChange}
      className={styles.group}
    >
      {options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          aria-label={option.isIconOnly === true ? option.label : undefined}
          title={option.isIconOnly === true ? option.label : undefined}
          className={[styles.item, option.isIconOnly === true ? styles.iconOnly : undefined]
            .filter(Boolean)
            .join(' ')}
        >
          {option.icon}
          {option.isIconOnly === true ? null : option.label}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}
