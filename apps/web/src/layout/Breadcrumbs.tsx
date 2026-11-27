import { ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './Breadcrumbs.module.css'

/** Breadcrumbs 的参数。 */
export interface BreadcrumbsProps {
  rootName: string
  /** 当前文件夹相对根目录的路径，按层拆开；根目录本身为空数组。 */
  segments: readonly string[]
  /** 点击上层时触发。depth 为保留的层数，0 表示根目录。 */
  onNavigate: (depth: number) => void
}

/** 显示从根目录到当前文件夹的路径，上层可以点击；路径太长时可横向滚动，打开时滚到最右。 */
export function Breadcrumbs({ rootName, segments, onNavigate }: BreadcrumbsProps): ReactElement {
  const t = useTranslate()
  const scrollRef = useRef<HTMLElement>(null)
  const names = [rootName, ...segments]

  useLayoutEffect(() => {
    const element = scrollRef.current
    if (element !== null) {
      element.scrollLeft = element.scrollWidth
      element.toggleAttribute('data-overflowing', element.scrollWidth > element.clientWidth)
    }
  }, [rootName, segments])

  return (
    <nav ref={scrollRef} aria-label={t('breadcrumbs')} className={styles.breadcrumbs}>
      <ol className={styles.list}>
        {names.map((name, depth) => {
          const isCurrent = depth === names.length - 1
          return (
            // 同名的文件夹可以出现在不同层，层数才是唯一的。
            // eslint-disable-next-line react/no-array-index-key
            <li key={depth} className={styles.item}>
              {depth > 0 ? <ChevronRight size={14} aria-hidden /> : null}
              {isCurrent ? (
                <span className={styles.current} aria-current="page" title={name}>
                  {name}
                </span>
              ) : (
                <button
                  type="button"
                  className={styles.link}
                  title={name}
                  onClick={() => onNavigate(depth)}
                >
                  {name}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
