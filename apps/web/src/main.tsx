import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { createTranslator, detectLocale } from './i18n/translate.ts'

const container = document.getElementById('root')
if (container === null) {
  throw new Error('Missing #root element')
}
const locale = detectLocale(navigator.languages)
document.documentElement.lang = locale
createRoot(container).render(
  <StrictMode>
    <App t={createTranslator(locale)} />
  </StrictMode>,
)
