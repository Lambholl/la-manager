import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { ApiClient } from './api/api-client.ts'
import { loadLocalePreference } from './i18n/locale-preference.ts'
import './styles/theme.css'
import './styles/base.css'
import { applyThemePreference, loadThemePreference } from './theme/theme-preference.ts'
import { UploadQueue } from './uploads/upload-queue.ts'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element')
}
const locale = loadLocalePreference()
const theme = loadThemePreference()
document.documentElement.lang = locale
applyThemePreference(theme)
const client = new ApiClient()
createRoot(container).render(
  <StrictMode>
    <App
      client={client}
      uploadQueue={new UploadQueue(client)}
      initialLocale={locale}
      initialTheme={theme}
    />
  </StrictMode>,
)
