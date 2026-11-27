import { en } from './messages/en.ts'
import { ja } from './messages/ja.ts'
import { zh } from './messages/zh.ts'

/** 界面语言代码，不区分地区变体。 */
export type Locale = 'zh' | 'ja' | 'en'

type BaseMessages = typeof zh

/** 所有文案键。 */
export type MessageKey = keyof BaseMessages

/** 一种语言的完整文案表，键和每条文案的参数与中文文案表相同。 */
export type Messages = { readonly [K in MessageKey]: BaseMessages[K] }

/** 文案键 K 需要的参数；不带参数的文案为空元组。 */
export type MessageArgs<K extends MessageKey> = BaseMessages[K] extends (
  ...args: infer TArgs
) => string
  ? TArgs
  : []

const CATALOGS: Readonly<Record<Locale, Messages>> = { zh, ja, en }
const FALLBACK_LOCALE: Locale = 'en'

/** 界面支持的语言，按语言选择器里的显示顺序。 */
export const LOCALES: readonly Locale[] = ['zh', 'ja', 'en']

/** 各语言在语言选择器里的名称，用该语言自己的写法，不随界面语言变化。 */
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = {
  zh: '中文',
  ja: '日本語',
  en: 'English',
}

/** value 是否是界面支持的语言代码。 */
export function isLocale(value: string): value is Locale {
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

/** 按键取文案，带参数的文案传入参数。 */
export type Translate = <K extends MessageKey>(key: K, ...args: MessageArgs<K>) => string

/** 创建指定语言的 Translate 函数。 */
export function createTranslator(locale: Locale): Translate {
  const messages = CATALOGS[locale]
  return <K extends MessageKey>(key: K, ...args: MessageArgs<K>) => {
    const message = messages[key]
    return typeof message === 'function'
      ? (message as (...values: readonly unknown[]) => string)(...args)
      : message
  }
}
