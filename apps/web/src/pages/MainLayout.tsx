import { isOperationAllowed } from '@la-manager/shared'
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { useLocation } from 'wouter'
import { AppShell } from '../layout/AppShell.tsx'
import { Sidebar } from '../layout/Sidebar.tsx'
import type { SidebarPage } from '../layout/Sidebar.tsx'
import { TRASH_PATH, getBrowsePath } from '../routes.ts'
import { useSession } from '../session/session-context.ts'

/** MainLayout 的参数。 */
export interface MainLayoutProps {
  /** 侧栏里高亮的页面；不对应侧栏任何一项的页面传 null。 */
  page: SidebarPage | null
  /** page 为 files 时高亮的根目录。 */
  currentRoot?: string | null
  /** 内容区上方的标题行；不传时没有标题行。 */
  header?: ReactNode
  overlay?: ReactNode
  children: ReactNode
}

/** 带顶栏和侧栏的应用页面，侧栏列出当前身份能浏览的根目录，能管理回收站时另有回收站入口。 */
export function MainLayout({
  page,
  currentRoot = null,
  header,
  overlay,
  children,
}: MainLayoutProps): ReactElement {
  const { session, roots } = useSession()
  const [, navigate] = useLocation()
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)

  function navigateFromSidebar(path: string): void {
    setIsNavigationOpen(false)
    navigate(path)
  }

  return (
    <AppShell
      isNavigationOpen={isNavigationOpen}
      onNavigationOpenChange={setIsNavigationOpen}
      header={header}
      overlay={overlay}
      sidebar={
        <Sidebar
          roots={roots}
          page={page ?? 'files'}
          currentRoot={page === 'files' ? currentRoot : null}
          onSelectRoot={(rootName) => navigateFromSidebar(getBrowsePath(rootName))}
          onOpenTrash={
            isOperationAllowed(session.identity, 'manageTrash', session.permissionSettings)
              ? () => navigateFromSidebar(TRASH_PATH)
              : undefined
          }
        />
      }
    >
      {children}
    </AppShell>
  )
}
