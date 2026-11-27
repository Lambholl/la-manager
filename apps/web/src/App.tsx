import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { HEALTH_PATH, healthResponseSchema } from '@la-manager/shared'
import type { MessageKey, Translate } from './i18n/translate.ts'

/** App 的参数。 */
export interface AppProps {
  t: Translate
}

type ServerStatus = 'checking' | 'ok' | 'failed'

const STATUS_KEYS: Readonly<Record<ServerStatus, MessageKey>> = {
  checking: 'serverStatusChecking',
  ok: 'serverStatusOk',
  failed: 'serverStatusFailed',
}

async function fetchServerStatus(signal: AbortSignal): Promise<ServerStatus> {
  const response = await fetch(HEALTH_PATH, { signal })
  return response.ok && healthResponseSchema.safeParse(await response.json()).success
    ? 'ok'
    : 'failed'
}

/** 显示应用名和与后端的连接状态。 */
export function App({ t }: AppProps): ReactElement {
  const [status, setStatus] = useState<ServerStatus>('checking')

  useEffect(() => {
    const controller = new AbortController()
    fetchServerStatus(controller.signal).then(setStatus, (error: unknown) => {
      if (!controller.signal.aborted) {
        console.error(error)
        setStatus('failed')
      }
    })
    return () => controller.abort()
  }, [])

  return (
    <main>
      <h1>{t('appName')}</h1>
      <p>{t(STATUS_KEYS[status])}</p>
    </main>
  )
}
