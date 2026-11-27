import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { useLocation } from 'wouter'
import { AppShell } from '../layout/AppShell.tsx'
import { Sidebar } from '../layout/Sidebar.tsx'
import type { SidebarPage } from '../layout/Sidebar.tsx'
import { SETTINGS_PATH, getBrowsePath, getLoginPath } from '../routes.ts'
import { useSession } from '../session/session-context.ts'

/** MainLayout 的参数。 */
export interface MainLayoutProps {
  /** 侧栏里高亮的页面；不对应侧栏任何一项的页面传 null。 */
  page: SidebarPage | null
  /** page 为 files 时高亮的根目录。 */
  currentRoot?: string | null
  header?: ReactNode
  overlay?: ReactNode
  children: ReactNode
}

/** 带侧栏的应用页面：侧栏列出当前身份能浏览的根目录，访客另有登录入口。 */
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
          canOpenTrash={false}
          onSelectRoot={(rootName) => navigateFromSidebar(getBrowsePath(rootName))}
          onSelectPage={(target) => {
            if (target === 'settings') {
              navigateFromSidebar(SETTINGS_PATH)
            }
          }}
          onLogIn={
            session.identity === 'visitor'
              ? () => navigateFromSidebar(getLoginPath(location.pathname + location.search))
              : undefined
          }
        />
      }
    >
      {children}
    </AppShell>
  )
}
