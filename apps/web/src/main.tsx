import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { ApiClient } from './api/api-client.ts'
import { loadLocalePreference } from './i18n/locale-preference.ts'
import './styles/theme.css'
import './styles/base.css'
import { applyThemePreference, loadThemePreference } from './theme/theme-preference.ts'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element')
}
const locale = loadLocalePreference()
const theme = loadThemePreference()
document.documentElement.lang = locale
applyThemePreference(theme)
createRoot(container).render(
  <StrictMode>
    <App client={new ApiClient()} initialLocale={locale} initialTheme={theme} />
  </StrictMode>,
)
