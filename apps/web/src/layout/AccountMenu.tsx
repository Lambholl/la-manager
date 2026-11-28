import { Toast } from '@base-ui/react/toast'
import { CircleUserRound, Link2Off, LogIn, LogOut } from 'lucide-react'
import { useState } from 'react'
import type { ReactElement } from 'react'
import { useLocation } from 'wouter'
import { usePathname, useSearch } from 'wouter/use-browser-location'
import { getErrorMessage } from '../api/error-message.ts'
import { revokeDownloadLinks } from '../api/transfers.ts'
import { Button } from '../components/Button.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { DropdownMenu } from '../components/DropdownMenu.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { LOGIN_PATH, getLoginPath } from '../routes.ts'
import type { SessionContextValue } from '../session/session-context.ts'
import styles from './TopBar.module.css'

/** AccountMenu 的参数。 */
export interface AccountMenuProps {
  session: SessionContextValue
}

/**
 * 管理员显示用户名，点开后可以作废全部下载链接（先确认）或退出登录，退出后回到首页；
 * 访客显示登录按钮，登录后回到当前页面，在登录页上什么也不显示。窄屏上两者都只显示图标。
 */
export function AccountMenu({
  session: { session, client, logOut },
}: AccountMenuProps): ReactElement | null {
  const t = useTranslate()
  const toastManager = Toast.useToastManager()
  const [, navigate] = useLocation()
  // 用未解码的地址拼登录后要回到的地址，和 AppRoutes 解析地址的方式一致。
  const pathname = usePathname()
  const search = useSearch()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isRevokeConfirmOpen, setIsRevokeConfirmOpen] = useState(false)

  function handleLogOut(): void {
    setIsLoggingOut(true)
    logOut().then(
      () => {
        setIsLoggingOut(false)
        navigate('/')
      },
      (error: unknown) => {
        toastManager.add({
          title: t('logOutFailed'),
          description: getErrorMessage(t, error),
          type: 'error',
        })
        setIsLoggingOut(false)
      },
    )
  }

  function handleRevokeResolve(isConfirmed: boolean): void {
    setIsRevokeConfirmOpen(false)
    if (!isConfirmed) {
      return
    }
    revokeDownloadLinks(client).then(
      () => toastManager.add({ title: t('downloadLinksRevoked') }),
      (error: unknown) =>
        toastManager.add({
          title: t('revokeDownloadLinksFailed'),
          description: getErrorMessage(t, error),
          type: 'error',
        }),
    )
  }

  if (session.identity === 'visitor') {
    if (pathname === LOGIN_PATH) {
      return null
    }
    return (
      <Button
        className={styles.compact}
        icon={<LogIn size={18} aria-hidden />}
        aria-label={t('logIn')}
        onClick={() => navigate(getLoginPath(pathname + search))}
      >
        <span className={styles.compactText}>{t('logIn')}</span>
      </Button>
    )
  }
  return (
    <>
      <DropdownMenu
        align="end"
        trigger={
          <Button
            className={styles.compact}
            icon={<CircleUserRound size={18} aria-hidden />}
            aria-label={t('loggedInAs', session.username)}
          >
            <span className={`${styles.compactText} ${styles.username}`}>{session.username}</span>
          </Button>
        }
        entries={[
          {
            kind: 'item',
            key: 'revokeDownloadLinks',
            label: t('revokeDownloadLinks'),
            icon: Link2Off,
            onSelect: () => setIsRevokeConfirmOpen(true),
          },
          { kind: 'separator', key: 'separator-log-out' },
          {
            kind: 'item',
            key: 'logOut',
            label: t('logOut'),
            icon: LogOut,
            disabled: isLoggingOut,
            onSelect: handleLogOut,
          },
        ]}
      />
      <ConfirmDialog
        open={isRevokeConfirmOpen}
        title={t('revokeDownloadLinksTitle')}
        description={t('revokeDownloadLinksDescription')}
        confirmLabel={t('revokeDownloadLinks')}
        isDanger
        onResolve={handleRevokeResolve}
      />
    </>
  )
}
