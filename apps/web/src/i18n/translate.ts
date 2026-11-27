import { en } from './messages/en.ts'
import { ja } from './messages/ja.ts'
import { zh } from './messages/zh.ts'

/** 界面语言代码，不区分地区变体。 */
export type Locale = 'zh' | 'ja' | 'en'

/** 所有文案键。 */
export type MessageKey = keyof typeof zh

/** 一种语言的完整文案表，键与中文文案表相同。 */
export type Messages = { readonly [K in MessageKey]: string }

const CATALOGS: Readonly<Record<Locale, Messages>> = { zh, ja, en }
const FALLBACK_LOCALE: Locale = 'en'

function isLocale(value: string): value is Locale {
  return Object.hasOwn(CATALOGS, value)
}

/**
 * 按浏览器语言列表选择界面语言：取每项的主标签（如 `zh-TW` 取 `zh`），第一个支持的语言胜出。
 *
 * @param languages 浏览器的语言偏好，通常是 `navigator.languages`。
 * @returns 都不支持时返回英语。
 */
export function detectLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const primary = language.split('-')[0]?.toLowerCase() ?? ''
    if (isLocale(primary)) {
      return primary
    }
  }
  return FALLBACK_LOCALE
}

/** 按键取文案。 */
export type Translate = (key: MessageKey) => string

/** 创建指定语言的 Translate 函数。 */
export function createTranslator(locale: Locale): Translate {
  const messages = CATALOGS[locale]
  return (key) => messages[key]
}
