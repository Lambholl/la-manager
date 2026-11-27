/** 主题选择：跟随系统，或固定为亮色、暗色。 */
export type ThemePreference = 'system' | 'light' | 'dark'

/** 主题选择器里的选项，按显示顺序。 */
export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark']

const STORAGE_KEY = 'la-manager.theme'

function isThemePreference(value: string | null): value is ThemePreference {
  return value !== null && (THEME_PREFERENCES as readonly string[]).includes(value)
}

/** 读取保存在浏览器本地的主题选择；没有保存过或读不到时返回 system。 */
export function loadThemePreference(): ThemePreference {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(STORAGE_KEY)
  } catch {
    // 浏览器禁用本地存储时按跟随系统处理。
  }
  return isThemePreference(stored) ? stored : 'system'
}

/** 把主题选择保存到浏览器本地；浏览器禁用本地存储时只在本次打开的页面里生效。 */
export function saveThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, preference)
  } catch {
    // 保存失败不影响当前页面，下次打开时回到跟随系统。
  }
}

/** 把主题选择应用到页面：设置或去掉 `<html>` 的 `data-theme`。 */
export function applyThemePreference(preference: ThemePreference): void {
  if (preference === 'system') {
    delete document.documentElement.dataset['theme']
  } else {
    document.documentElement.dataset['theme'] = preference
  }
}
