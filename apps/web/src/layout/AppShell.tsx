import { Dialog } from '@base-ui/react/dialog'
import { Menu } from 'lucide-react'
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { IconButton } from '../components/IconButton.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { AppFrame } from './AppFrame.tsx'
import styles from './AppShell.module.css'
import { scrollContainerContext } from './scroll-container-context.ts'

/** AppShell 的参数。 */
export interface AppShellProps {
  /** 侧栏内容；宽屏常驻左侧，窄屏放在抽屉里。 */
  sidebar: ReactNode
  /** 内容区上方的标题行，如面包屑、搜索框和操作按钮；放不下时换行。不传时没有标题行。 */
  header?: ReactNode
  children: ReactNode
  /** 浮在内容区底部居中的内容，如选中条；出现和消失时不移动内容区里的其他内容。 */
  overlay?: ReactNode
  /** 窄屏抽屉是否打开。 */
  isNavigationOpen: boolean
  /** 点顶栏的菜单按钮时以 true 触发；按 Esc 或点遮罩时以 false 触发。选中侧栏项后由调用方关闭。 */
  onNavigationOpenChange: (isOpen: boolean) => void
}

/** 显示应用的整体布局：顶栏、侧栏、标题行和内容区；内容区的滚动容器通过 scrollContainerContext 提供给 children。 */
export function AppShell({
  sidebar,
  header,
  children,
  overlay,
  isNavigationOpen,
  onNavigationOpenChange,
}: AppShellProps): ReactElement {
  const t = useTranslate()
  const [contentElement, setContentElement] = useState<HTMLElement | null>(null)
  return (
    <AppFrame
      topBarLeading={
        <IconButton
          className={styles.menuButton}
          icon={<Menu size={20} />}
          label={t('openNavigation')}
          onClick={() => onNavigationOpenChange(true)}
        />
      }
    >
      <div className={styles.shell}>
        <aside className={styles.sidebar}>{sidebar}</aside>
        <div className={styles.main}>
          {header === undefined || header === null ? null : (
            <div className={styles.header}>{header}</div>
          )}
          <main
            ref={setContentElement}
            className={styles.content}
            data-has-overlay={overlay === undefined || overlay === null ? undefined : ''}
          >
            <scrollContainerContext.Provider value={contentElement}>
              {children}
            </scrollContainerContext.Provider>
          </main>
          {overlay === undefined || overlay === null ? null : (
            <div className={styles.overlay}>{overlay}</div>
          )}
        </div>
        <Dialog.Root open={isNavigationOpen} onOpenChange={onNavigationOpenChange}>
          <Dialog.Portal>
            <Dialog.Backdrop className={styles.backdrop} />
            <Dialog.Popup className={styles.drawer} aria-label={t('navigation')}>
              {sidebar}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </AppFrame>
  )
}
