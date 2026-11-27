import { detectLocale, isLocale } from './translate.ts'
import type { Locale } from './translate.ts'

const STORAGE_KEY = 'la-manager.locale'

/** 读取保存在浏览器本地的界面语言；没有保存过或读不到时按浏览器语言选择。 */
export function loadLocalePreference(): Locale {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(STORAGE_KEY)
  } catch {
    // 浏览器禁用本地存储时按浏览器语言选择。
  }
  return stored !== null && isLocale(stored) ? stored : detectLocale(navigator.languages)
}

/** 把界面语言保存到浏览器本地；浏览器禁用本地存储时只在本次打开的页面里生效。 */
export function saveLocalePreference(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // 保存失败不影响当前页面，下次打开时按浏览器语言选择。
  }
}
