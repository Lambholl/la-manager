import { Progress } from '@base-ui/react/progress'
import type { ReactElement } from 'react'
import styles from './ProgressBar.module.css'

/** ProgressBar 的参数。 */
export interface ProgressBarProps {
  /** 0 到 100；null 表示不知道总量。 */
  value: number | null
  /** 无障碍名称。 */
  label: string
  className?: string | undefined
}

/** 显示凹陷轨道里的进度条。 */
export function ProgressBar({ value, label, className }: ProgressBarProps): ReactElement {
  return (
    <Progress.Root value={value} aria-label={label} className={className}>
      <Progress.Track className={styles.track}>
        <Progress.Indicator className={styles.indicator} />
      </Progress.Track>
    </Progress.Root>
  )
}
