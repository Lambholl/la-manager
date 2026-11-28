import {
  ROOTS_PATH,
  SESSION_PATH,
  rootsResponseSchema,
  sessionResponseSchema,
} from '@la-manager/shared'
import type { LoginRequest, RootsResponse, SessionResponse } from '@la-manager/shared'
import { useEffect, useMemo, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { navigate } from 'wouter/use-browser-location'
import type { ApiClient } from '../api/api-client.ts'
import { getErrorMessage } from '../api/error-message.ts'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { AppFrame } from '../layout/AppFrame.tsx'
import { getLoginPath } from '../routes.ts'
import { sessionContext } from './session-context.ts'
import type { SessionContextValue } from './session-context.ts'
import styles from './SessionProvider.module.css'

/** SessionProvider 的参数。 */
export interface SessionProviderProps {
  /** 整个应用共用的接口客户端；读取会话后设置它的 CSRF token。 */
  client: ApiClient
  /** 会话读取完成后才渲染。 */
  children: ReactNode
}

interface LoadedSession {
  session: SessionResponse
  roots: RootsResponse['roots']
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; loaded: LoadedSession }

async function loadSession(client: ApiClient, signal?: AbortSignal): Promise<LoadedSession> {
  const session = await client.requestJson('GET', SESSION_PATH, sessionResponseSchema, { signal })
  return { session, roots: await loadRoots(client, session, signal) }
}

async function loadRoots(
  client: ApiClient,
  session: SessionResponse,
  signal?: AbortSignal,
): Promise<RootsResponse['roots']> {
  client.setCsrfToken(session.identity === 'admin' ? session.csrfToken : null)
  const { roots } = await client.requestJson('GET', ROOTS_PATH, rootsResponseSchema, { signal })
  return roots
}

/**
 * 读取当前身份和能浏览的根目录，通过 sessionContext 提供给子组件；读取时在顶栏下显示加载提示，失败时可重试。
 * 管理员的请求被拒绝时重新读取会话；会话已失效（过期或密码已修改）时转到登录页。
 */
export function SessionProvider({ client, children }: SessionProviderProps): ReactElement {
  const t = useTranslate()
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [loadCount, setLoadCount] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    loadSession(client, controller.signal).then(
      (loaded) => setState({ status: 'ready', loaded }),
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', error })
        }
      },
    )
    return () => controller.abort()
  }, [client, loadCount])

  useEffect(() => {
    client.setAccessDeniedListener(() => {
      const nextPath = location.pathname + location.search
      loadSession(client).then(
        (loaded) => {
          // 仍是管理员时，404 是路径确实不存在，由发请求的页面显示。
          if (loaded.session.identity === 'visitor') {
            setState({ status: 'ready', loaded })
            navigate(getLoginPath(nextPath))
          }
        },
        (error: unknown) => setState({ status: 'error', error }),
      )
    })
    return () => client.setAccessDeniedListener(null)
  }, [client])

  const value = useMemo((): SessionContextValue | null => {
    if (state.status !== 'ready') {
      return null
    }
    return {
      ...state.loaded,
      client,
      logIn: async (request: LoginRequest) => {
        const session = await client.requestJson('POST', SESSION_PATH, sessionResponseSchema, {
          body: request,
        })
        setState({ status: 'ready', loaded: { session, roots: await loadRoots(client, session) } })
      },
      logOut: async () => {
        await client.requestEmpty('DELETE', SESSION_PATH)
        setState({ status: 'ready', loaded: await loadSession(client) })
      },
    }
  }, [client, state])

  if (state.status === 'loading') {
    return (
      <AppFrame>
        <div className={styles.screen}>
          <StatusPanel status="loading" />
        </div>
      </AppFrame>
    )
  }
  if (value === null) {
    return (
      <AppFrame>
        <div className={styles.screen}>
          <StatusPanel
            status="error"
            title={t('appLoadFailed')}
            detail={state.status === 'error' ? getErrorMessage(t, state.error) : ''}
            onRetry={() => {
              setState({ status: 'loading' })
              setLoadCount((count) => count + 1)
            }}
          />
        </div>
      </AppFrame>
    )
  }
  return <sessionContext.Provider value={value}>{children}</sessionContext.Provider>
}
