import { Toast } from '@base-ui/react/toast'
import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { Toaster } from '../components/Toaster.tsx'
import { LOCALES, createTranslator } from '../i18n/translate.ts'
import type { Locale } from '../i18n/translate.ts'
import { translateContext } from '../i18n/translate-context.ts'
import { preferencesContext } from '../preferences/preferences-context.ts'
import type { Preferences } from '../preferences/preferences-context.ts'
import {
  THEME_PREFERENCES,
  applyThemePreference,
  loadThemePreference,
  saveThemePreference,
} from '../theme/theme-preference.ts'
import type { ThemePreference } from '../theme/theme-preference.ts'
import { ComponentGallery } from './ComponentGallery.tsx'
import { LayoutDemo } from './LayoutDemo.tsx'
import type { FolderDemoState } from './LayoutDemo.tsx'
import styles from './Showcase.module.css'

type ShowcasePage = 'layout' | 'components'

const PAGES: readonly ShowcasePage[] = ['layout', 'components']
const FOLDER_STATES: readonly FolderDemoState[] = ['entries', 'loading', 'empty', 'error']

function readPage(): ShowcasePage {
  return window.location.hash === '#components' ? 'components' : 'layout'
}

/** 展示页打开时的界面语言；入口在首次渲染前把它写到 `<html lang>`。 */
export const SHOWCASE_INITIAL_LOCALE: Locale = 'zh'

/**
 * 显示组件展示页：顶部的控制条切换页面、主题、界面语言和文件夹状态，
 * 下面是用固定数据拼出的应用布局，或者逐个列出的基础组件。控制条的文字不经文案表。
 * 打开前由调用方把保存的主题应用到页面。
 */
export function Showcase(): ReactElement {
  const [page, setPage] = useState<ShowcasePage>(readPage)
  const [theme, setTheme] = useState<ThemePreference>(loadThemePreference)
  const [locale, setLocale] = useState<Locale>(SHOWCASE_INITIAL_LOCALE)
  const [folderState, setFolderState] = useState<FolderDemoState>('entries')
  const t = useMemo(() => createTranslator(locale), [locale])

  function handlePageChange(next: ShowcasePage): void {
    window.location.hash = next
    setPage(next)
  }

  function handleThemeChange(next: ThemePreference): void {
    applyThemePreference(next)
    saveThemePreference(next)
    setTheme(next)
  }

  function handleLocaleChange(next: Locale): void {
    document.documentElement.lang = next
    setLocale(next)
  }

  // 布局演示里的顶栏和控制条改的是同一份主题和界面语言。
  const preferences: Preferences = {
    locale,
    theme,
    setLocale: handleLocaleChange,
    setTheme: handleThemeChange,
  }

  return (
    <preferencesContext.Provider value={preferences}>
      <translateContext.Provider value={t}>
        <Toast.Provider>
          <div className={styles.page}>
            <div className={styles.devBar}>
              <span className={styles.devTitle}>showcase</span>
              <SegmentedControl
                label="Page"
                value={page}
                options={PAGES.map((value) => ({ value, label: value }))}
                onValueChange={handlePageChange}
              />
              <SegmentedControl
                label="Theme"
                value={theme}
                options={THEME_PREFERENCES.map((value) => ({ value, label: value }))}
                onValueChange={handleThemeChange}
              />
              <SegmentedControl
                label="Locale"
                value={locale}
                options={LOCALES.map((value) => ({ value, label: value }))}
                onValueChange={handleLocaleChange}
              />
              {page === 'layout' ? (
                <SegmentedControl
                  label="Folder state"
                  value={folderState}
                  options={FOLDER_STATES.map((value) => ({ value, label: value }))}
                  onValueChange={setFolderState}
                />
              ) : null}
            </div>
            <div className={styles.body}>
              {page === 'layout' ? <LayoutDemo folderState={folderState} /> : <ComponentGallery />}
            </div>
          </div>
          <Toaster />
        </Toast.Provider>
      </translateContext.Provider>
    </preferencesContext.Provider>
  )
}
