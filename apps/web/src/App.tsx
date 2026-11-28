import { Toast } from '@base-ui/react/toast'
import { isOperationAllowed } from '@la-manager/shared'
import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { Redirect, Route, Switch } from 'wouter'
import { usePathname, useSearch } from 'wouter/use-browser-location'
import type { ApiClient } from './api/api-client.ts'
import { Toaster } from './components/Toaster.tsx'
import { clipboardContext } from './files/clipboard-context.ts'
import type { ClipboardContextValue, FileClipboard } from './files/clipboard-context.ts'
import { saveLocalePreference } from './i18n/locale-preference.ts'
import { createTranslator } from './i18n/translate.ts'
import type { Locale } from './i18n/translate.ts'
import { translateContext } from './i18n/translate-context.ts'
import { BrowsePage } from './pages/BrowsePage.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'
import { TrashPage } from './pages/TrashPage.tsx'
import { preferencesContext } from './preferences/preferences-context.ts'
import type { Preferences } from './preferences/preferences-context.ts'
import {
  BROWSE_PREFIX,
  LOGIN_PATH,
  TRASH_PATH,
  getBrowsePath,
  getLoginPath,
  getNextPath,
  parseBrowsePath,
} from './routes.ts'
import { SessionProvider } from './session/SessionProvider.tsx'
import { useSession } from './session/session-context.ts'
import { applyThemePreference, saveThemePreference } from './theme/theme-preference.ts'
import type { ThemePreference } from './theme/theme-preference.ts'
import type { UploadQueue } from './uploads/upload-queue.ts'
import { UploadProvider } from './uploads/UploadProvider.tsx'

/** App 的参数。 */
export interface AppProps {
  /** 整个应用共用的接口客户端。 */
  client: ApiClient
  /** 整个应用共用的上传队列，使用 client 发送请求。 */
  uploadQueue: UploadQueue
  /** 打开页面时的界面语言，已写到 `<html lang>`。 */
  initialLocale: Locale
  /** 打开页面时的主题选择，已应用到页面。 */
  initialTheme: ThemePreference
}

function AppRoutes(): ReactElement {
  const { session, roots } = useSession()
  // 用未解码的地址：wouter 匹配前会整体解码，名称里编码过的 `%`、`/` 就分不清了。
  const pathname = usePathname()
  const search = useSearch()

  if (session.identity === 'visitor' && !session.hasPublicRoot && pathname !== LOGIN_PATH) {
    return <Redirect to={getLoginPath(pathname + search)} replace />
  }
  // 配置至少有一个根目录，管理员总有根目录；访客走到这里时一定有公开根目录。
  const firstRoot = roots[0]
  const homePath = firstRoot === undefined ? LOGIN_PATH : getBrowsePath(firstRoot.name)
  const browseTarget = parseBrowsePath(pathname)
  const nextPath = getNextPath(search)
  // Switch 在路由之间复用同一个组件实例，Redirect 只在挂载时跳转一次；以目标地址作 key，换目标时重新挂载。
  return (
    <Switch>
      <Route path={LOGIN_PATH}>
        {session.identity === 'admin' ? (
          <Redirect key={nextPath} to={nextPath} replace />
        ) : (
          <LoginPage />
        )}
      </Route>
      <Route path={TRASH_PATH}>
        {isOperationAllowed(session.identity, 'manageTrash', session.permissionSettings) ? (
          <TrashPage />
        ) : (
          <Redirect key={TRASH_PATH} to={getLoginPath(TRASH_PATH)} replace />
        )}
      </Route>
      <Route path={`${BROWSE_PREFIX}*`}>
        {browseTarget === null ? <NotFoundPage /> : <BrowsePage target={browseTarget} />}
      </Route>
      <Route path="/">
        <Redirect key={homePath} to={homePath} replace />
      </Route>
      <Route>
        <NotFoundPage />
      </Route>
    </Switch>
  )
}

/** 应用的根组件：提供界面语言、主题、会话、剪贴板和上传队列，按地址显示登录、浏览和回收站等页面。 */
export function App({ client, uploadQueue, initialLocale, initialTheme }: AppProps): ReactElement {
  const [locale, setLocale] = useState(initialLocale)
  const [theme, setTheme] = useState(initialTheme)
  const [clipboard, setClipboard] = useState<FileClipboard | null>(null)
  const clipboardValue = useMemo(
    (): ClipboardContextValue => ({ clipboard, setClipboard }),
    [clipboard],
  )
  const t = useMemo(() => createTranslator(locale), [locale])
  const preferences = useMemo(
    (): Preferences => ({
      locale,
      theme,
      setLocale: (next) => {
        saveLocalePreference(next)
        document.documentElement.lang = next
        setLocale(next)
      },
      setTheme: (next) => {
        saveThemePreference(next)
        applyThemePreference(next)
        setTheme(next)
      },
    }),
    [locale, theme],
  )

  return (
    <preferencesContext.Provider value={preferences}>
      <translateContext.Provider value={t}>
        <Toast.Provider>
          <SessionProvider client={client}>
            <clipboardContext.Provider value={clipboardValue}>
              <UploadProvider queue={uploadQueue}>
                <AppRoutes />
              </UploadProvider>
            </clipboardContext.Provider>
          </SessionProvider>
          <Toaster />
        </Toast.Provider>
      </translateContext.Provider>
    </preferencesContext.Provider>
  )
}
