import { Toast } from '@base-ui/react/toast'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Toaster } from './components/Toaster.tsx'
import { createTranslator, detectLocale } from './i18n/translate.ts'
import { translateContext } from './i18n/translate-context.ts'
import './styles/theme.css'
import './styles/base.css'
import { applyThemePreference, loadThemePreference } from './theme/theme-preference.ts'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element')
}
applyThemePreference(loadThemePreference())
const locale = detectLocale(navigator.languages)
const t = createTranslator(locale)
document.documentElement.lang = locale
createRoot(container).render(
  <StrictMode>
    <translateContext.Provider value={t}>
      <Toast.Provider>
        <App t={t} />
        <Toaster />
      </Toast.Provider>
    </translateContext.Provider>
  </StrictMode>,
)
