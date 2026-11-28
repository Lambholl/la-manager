import type { ReactElement, ReactNode } from 'react'
import styles from './AppFrame.module.css'
import { TopBar } from './TopBar.tsx'

/** AppFrame 的参数。 */
export interface AppFrameProps {
  /** 显示在顶栏应用名前面的内容，如窄屏上打开导航的按钮。 */
  topBarLeading?: ReactNode
  /** 占满顶栏以下的高度，超出时在这一区域里滚动。 */
  children: ReactNode
}

/** 显示整个窗口宽的顶栏和它下面的页面内容。 */
export function AppFrame({ topBarLeading, children }: AppFrameProps): ReactElement {
  return (
    <div className={styles.frame}>
      <TopBar leading={topBarLeading} />
      <div className={styles.body}>{children}</div>
    </div>
  )
}
