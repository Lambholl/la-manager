import { createContext, use } from 'react'
import type { Locale } from '../i18n/translate.ts'
import type { ThemePreference } from '../theme/theme-preference.ts'

/** 界面语言和主题的当前选择，以及修改它们的函数。 */
export interface Preferences {
  locale: Locale
  theme: ThemePreference
  /** 切换界面语言并保存到浏览器本地。 */
  setLocale: (locale: Locale) => void
  /** 切换主题并保存到浏览器本地。 */
  setTheme: (theme: ThemePreference) => void
}

/** 当前的界面语言和主题，由应用根组件提供。 */
export const preferencesContext = createContext<Preferences | null>(null)

/**
 * 取当前的界面语言和主题。
 *
 * @throws Error 组件不在 preferencesContext 之内时抛出。
 */
export function usePreferences(): Preferences {
  const preferences = use(preferencesContext)
  if (preferences === null) {
    throw new Error('usePreferences must be used inside preferencesContext')
  }
  return preferences
}
