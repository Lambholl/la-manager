import { createContext, use } from 'react'
import type { Translate } from './translate.ts'

/** 当前界面语言的 Translate 函数，由应用根组件提供。 */
export const translateContext = createContext<Translate | null>(null)

/**
 * 取当前界面语言的 Translate 函数。
 *
 * @throws Error 组件不在 translateContext 之内时抛出。
 */
export function useTranslate(): Translate {
  const translate = use(translateContext)
  if (translate === null) {
    throw new Error('useTranslate must be used inside translateContext')
  }
  return translate
}
