import { Toast } from '@base-ui/react/toast'
import { LogIn, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { useLocation } from 'wouter'
import { getErrorMessage } from '../api/error-message.ts'
import { Button } from '../components/Button.tsx'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { LOCALES, LOCALE_NAMES } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { usePreferences } from '../preferences/preferences-context.ts'
import { SETTINGS_PATH, getLoginPath } from '../routes.ts'
import { useSession } from '../session/session-context.ts'
import styles from './SettingsPage.module.css'
import { MainLayout } from './MainLayout.tsx'

function SettingsSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}): ReactElement {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      {children}
    </section>
  )
}

/** 显示设置页：界面语言、主题，以及登录状态和登录、退出登录按钮。 */
export function SettingsPage(): ReactElement {
  const t = useTranslate()
  const { session, logOut } = useSession()
  const { locale, theme, setLocale, setTheme } = usePreferences()
  const toastManager = Toast.useToastManager()
  const [, navigate] = useLocation()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  function handleLogOut(): void {
    setIsLoggingOut(true)
    logOut().then(
      () => navigate('/'),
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

  return (
    <MainLayout page="settings" header={<h1 className={styles.title}>{t('settings')}</h1>}>
      <div className={styles.page}>
        <SettingsSection title={t('language')}>
          <SegmentedControl
            label={t('language')}
            value={locale}
            options={LOCALES.map((option) => ({ value: option, label: LOCALE_NAMES[option] }))}
            onValueChange={setLocale}
          />
        </SettingsSection>
        <SettingsSection title={t('theme')}>
          <SegmentedControl
            label={t('theme')}
            value={theme}
            options={[
              { value: 'system', label: t('themeSystem'), icon: <Monitor size={16} /> },
              { value: 'light', label: t('themeLight'), icon: <Sun size={16} /> },
              { value: 'dark', label: t('themeDark'), icon: <Moon size={16} /> },
            ]}
            onValueChange={setTheme}
          />
        </SettingsSection>
        <SettingsSection title={t('account')}>
          {session.identity === 'admin' ? (
            <div className={styles.account}>
              <p>{t('loggedInAs', session.username)}</p>
              <Button
                icon={<LogOut size={16} aria-hidden />}
                disabled={isLoggingOut}
                onClick={handleLogOut}
              >
                {t('logOut')}
              </Button>
            </div>
          ) : (
            <div className={styles.account}>
              <p>{t('notLoggedIn')}</p>
              <Button
                variant="primary"
                icon={<LogIn size={16} aria-hidden />}
                onClick={() => navigate(getLoginPath(SETTINGS_PATH))}
              >
                {t('logIn')}
              </Button>
            </div>
          )}
        </SettingsSection>
      </div>
    </MainLayout>
  )
}
