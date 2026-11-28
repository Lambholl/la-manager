import { useVirtualizer } from '@tanstack/react-virtual'
import type { Virtualizer } from '@tanstack/react-virtual'
import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { useScrollContainer } from '../layout/scroll-container-context.ts'

// 可见范围上下各多渲染的行数，快速滚动时不露出空白。
const OVERSCAN_ROWS = 6

/** useVirtualRows 的参数。 */
export interface VirtualRowsOptions {
  /** 总行数。 */
  count: number
  /** 一行还没渲染、量不到时按这个高度估算，单位 px。 */
  estimatedRowHeight: number
  /** 第 index 行的稳定标识，行的顺序变化后量过的高度仍跟着这一行。 */
  getRowKey: (index: number) => string
  /**
   * 包住所有行的元素；从它的上沿开始排列各行。
   * 它上方高度会变的内容要和它放在滚动容器的同一个子元素里，否则内容变高后各行的位置不更新。
   */
  bodyRef: RefObject<HTMLElement | null>
}

/** useVirtualRows 的结果。 */
export interface VirtualRows {
  /** 每一行渲染后把元素交给 `virtualizer.measureElement`，元素带 `data-index`。 */
  virtualizer: Virtualizer<HTMLElement, Element>
  /** 要渲染的行的序号，从小到大。 */
  indexes: number[]
  /** 第一行渲染的行上方要留出的高度，单位 px。 */
  paddingTop: number
  /** 最后一行渲染的行下方要留出的高度，单位 px。 */
  paddingBottom: number
}

// 行容器上沿到滚动容器内容上沿的距离。容器上方的列标题等内容高度变化时重新计算。
function useOffsetInScrollContainer(
  bodyRef: RefObject<HTMLElement | null>,
  scrollElement: HTMLElement | null,
): number {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const body = bodyRef.current
    if (body === null || scrollElement === null) {
      return undefined
    }
    const observer = new ResizeObserver(() => {
      setOffset(
        body.getBoundingClientRect().top -
          scrollElement.getBoundingClientRect().top +
          scrollElement.scrollTop,
      )
    })
    // 滚动容器的宽度会改变上方内容的换行；上方内容变高时，行容器和它之间至少有一层祖先随之变高。
    observer.observe(scrollElement)
    for (
      let ancestor = body.parentElement;
      ancestor !== null && ancestor !== scrollElement;
      ancestor = ancestor.parentElement
    ) {
      observer.observe(ancestor)
    }
    return () => observer.disconnect()
  }, [bodyRef, scrollElement])
  return offset
}

/** 只渲染 AppShell 内容区里看得见的行，用上下留白撑出全部行的高度。 */
export function useVirtualRows({
  count,
  estimatedRowHeight,
  getRowKey,
  bodyRef,
}: VirtualRowsOptions): VirtualRows {
  const scrollElement = useScrollContainer()
  const scrollMargin = useOffsetInScrollContainer(bodyRef, scrollElement)
  // 构建没有启用 React Compiler，这个 Hook 不会被自动缓存，返回的函数每次渲染都是最新的。
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer<HTMLElement, Element>({
    count,
    getScrollElement: () => scrollElement,
    estimateSize: () => estimatedRowHeight,
    getItemKey: getRowKey,
    overscan: OVERSCAN_ROWS,
    scrollMargin,
    // 测量发生在 React 渲染期间，同步刷新会触发 React 的 flushSync 警告。
    useFlushSync: false,
  })
  const items = virtualizer.getVirtualItems()
  const first = items[0]
  const last = items.at(-1)
  return {
    virtualizer,
    indexes: items.map((item) => item.index),
    paddingTop: first === undefined ? 0 : first.start - scrollMargin,
    paddingBottom: last === undefined ? 0 : virtualizer.getTotalSize() - (last.end - scrollMargin),
  }
}
