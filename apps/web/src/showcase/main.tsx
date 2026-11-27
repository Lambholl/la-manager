// 组件展示页的入口，只由开发服务器提供（/showcase.html），vite build 只打包 index.html。
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/theme.css'
import '../styles/base.css'
import { applyThemePreference, loadThemePreference } from '../theme/theme-preference.ts'
import { SHOWCASE_INITIAL_LOCALE, Showcase } from './Showcase.tsx'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element')
}
applyThemePreference(loadThemePreference())
document.documentElement.lang = SHOWCASE_INITIAL_LOCALE
createRoot(container).render(
  <StrictMode>
    <Showcase />
  </StrictMode>,
)
