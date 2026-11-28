import { createContext, useContext } from 'react'

/** AppShell 内容区的滚动容器，挂载前为 null。 */
export const scrollContainerContext = createContext<HTMLElement | null>(null)

/** 取 AppShell 内容区的滚动容器；不在 AppShell 里或容器还没挂载时为 null。 */
export function useScrollContainer(): HTMLElement | null {
  return useContext(scrollContainerContext)
}
