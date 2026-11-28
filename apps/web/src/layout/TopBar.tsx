import { Languages, Monitor, Moon, Sun, SunMoon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { use } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { ChoiceMenu } from '../components/ChoiceMenu.tsx'
import { IconButton } from '../components/IconButton.tsx'
import type { MessageKey } from '../i18n/translate.ts'
import { LOCALES, LOCALE_NAMES } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { usePreferences } from '../preferences/preferences-context.ts'
import { sessionContext } from '../session/session-context.ts'
import { THEME_PREFERENCES } from '../theme/theme-preference.ts'
import type { ThemePreference } from '../theme/theme-preference.ts'
import { AccountMenu } from './AccountMenu.tsx'
import styles from './TopBar.module.css'

const THEME_ICONS: Readonly<Record<ThemePreference, LucideIcon>> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
}

const THEME_LABELS: Readonly<Record<ThemePreference, MessageKey>> = {
  system: 'themeSystem',
  light: 'themeLight',
  dark: 'themeDark',
}

/** TopBar 的参数。 */
export interface TopBarProps {
  /** 显示在应用名前面的内容，如窄屏上打开导航的按钮。 */
  leading?: ReactNode
}

/** 显示应用名、界面语言和主题的切换菜单；会话读取完成后另有账户菜单或登录按钮。 */
export function TopBar({ leading }: TopBarProps): ReactElement {
  const t = useTranslate()
  const { locale, theme, setLocale, setTheme } = usePreferences()
  // 会话读取完成前，加载提示和读取失败的页面上也显示顶栏，这时还没有会话。
  const session = use(sessionContext)
  return (
    <header className={styles.bar}>
      {leading}
      <div className={styles.brand}>
        <span className={styles.logo} aria-hidden>
          λ
        </span>
        manager
      </div>
      <div className={styles.actions}>
        <ChoiceMenu
          align="end"
          label={t('language')}
          trigger={<IconButton icon={<Languages size={20} />} label={t('language')} />}
          value={locale}
          options={LOCALES.map((value) => ({ value, label: LOCALE_NAMES[value] }))}
          onValueChange={setLocale}
        />
        <ChoiceMenu
          align="end"
          label={t('theme')}
          trigger={<IconButton icon={<SunMoon size={20} />} label={t('theme')} />}
          value={theme}
          options={THEME_PREFERENCES.map((value) => ({
            value,
            label: t(THEME_LABELS[value]),
            icon: THEME_ICONS[value],
          }))}
          onValueChange={setTheme}
        />
        {session === null ? null : <AccountMenu session={session} />}
      </div>
    </header>
  )
}
