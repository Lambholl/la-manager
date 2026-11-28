import {
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  selectMatches,
  setSearchQuery,
} from '@codemirror/search'
import type { EditorState } from '@codemirror/state'
import { runScopeHandlers } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import {
  ArrowDown,
  ArrowUp,
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  Regex,
  Replace,
  ReplaceAll,
  WholeWord,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import type { KeyboardEvent, ReactElement, ReactNode } from 'react'
import { IconButton } from '../components/IconButton.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import styles from './SearchPanel.module.css'

/** SearchPanel 的参数。 */
export interface SearchPanelProps {
  view: EditorView
  /** 编辑器的最新状态，查询条件、匹配数和当前匹配都从这里读。 */
  state: EditorState
  readOnly: boolean
  /** 是否显示替换一行；readOnly 为 true 时总不显示。 */
  isReplaceOpen: boolean
  onReplaceOpenChange: (isOpen: boolean) => void
  /** 为 true 时聚焦替换输入框，聚焦后触发 onReplaceFocused。 */
  shouldFocusReplace: boolean
  onReplaceFocused: () => void
}

// 数到这么多个匹配就停，长文档里匹配很多时不必每次输入都数完。
const MAX_COUNTED_MATCHES = 999

interface MatchCount {
  /** 当前选区正好是第几个匹配，从 1 开始；选区不是匹配时为 null。 */
  current: number | null
  total: number
  isTruncated: boolean
}

function countMatches(query: SearchQuery, state: EditorState): MatchCount {
  const { from, to } = state.selection.main
  const cursor = query.getCursor(state)
  let current: number | null = null
  let total = 0
  for (let result = cursor.next(); !result.done; result = cursor.next()) {
    total += 1
    if (result.value.from === from && result.value.to === to) {
      current = total
    }
    if (total >= MAX_COUNTED_MATCHES) {
      return { current, total, isTruncated: true }
    }
  }
  return { current, total, isTruncated: false }
}

interface ToggleProps {
  label: string
  icon: ReactNode
  isPressed: boolean
  onPressedChange: (isPressed: boolean) => void
}

function Toggle({ label, icon, isPressed, onPressedChange }: ToggleProps): ReactElement {
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={label}
      aria-pressed={isPressed}
      title={label}
      onClick={() => onPressedChange(!isPressed)}
    >
      {icon}
    </button>
  )
}

/**
 * 显示编辑器的查找和替换栏：查找框内可切换区分大小写、全字匹配和正则表达式，显示匹配数，
 * 可跳到上一个或下一个匹配；可编辑时还能展开替换一行。Esc 关闭，回车跳到下一个匹配。
 */
export function SearchPanel({
  view,
  state,
  readOnly,
  isReplaceOpen,
  onReplaceOpenChange,
  shouldFocusReplace,
  onReplaceFocused,
}: SearchPanelProps): ReactElement {
  const t = useTranslate()
  const findInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const query = getSearchQuery(state)
  const isReplaceShown = isReplaceOpen && !readOnly
  const matches = useMemo(() => {
    const currentQuery = getSearchQuery(state)
    return currentQuery.valid ? countMatches(currentQuery, state) : null
  }, [state])

  useEffect(() => {
    findInputRef.current?.focus()
    findInputRef.current?.select()
  }, [])

  useEffect(() => {
    if (shouldFocusReplace) {
      replaceInputRef.current?.focus()
      replaceInputRef.current?.select()
      onReplaceFocused()
    }
  }, [shouldFocusReplace, onReplaceFocused])

  function updateQuery(change: Partial<ConstructorParameters<typeof SearchQuery>[0]>): void {
    const next = new SearchQuery({
      search: query.search,
      replace: query.replace,
      caseSensitive: query.caseSensitive,
      wholeWord: query.wholeWord,
      regexp: query.regexp,
      literal: query.literal,
      ...change,
    })
    view.dispatch({ effects: setSearchQuery.of(next) })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, isReplaceField: boolean): void {
    // 编辑器的键位里属于查找栏的绑定（Esc 关闭、Ctrl+F 重新选中查找框等）要由查找栏自己转交。
    if (runScopeHandlers(view, event.nativeEvent, 'search-panel')) {
      event.preventDefault()
      return
    }
    // 输入法组字时的回车是确认候选词，不是查找。
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) {
      return
    }
    event.preventDefault()
    if (isReplaceField) {
      if ((event.ctrlKey || event.metaKey) && event.altKey) {
        replaceAll(view)
      } else {
        replaceNext(view)
      }
    } else if (event.altKey) {
      selectMatches(view)
    } else if (event.shiftKey) {
      findPrevious(view)
    } else {
      findNext(view)
    }
  }

  function getCountText(): string {
    if (query.search === '') {
      return ''
    }
    if (matches === null || matches.total === 0) {
      return t('editorNoResults')
    }
    return t('editorMatchPosition', matches.current, matches.total, matches.isTruncated)
  }

  const hasMatches = matches !== null && matches.total > 0
  return (
    <div className={styles.panel}>
      {readOnly ? null : (
        <button
          type="button"
          className={styles.expand}
          aria-label={t('editorToggleReplace')}
          aria-expanded={isReplaceShown}
          title={t('editorToggleReplace')}
          onClick={() => onReplaceOpenChange(!isReplaceOpen)}
        >
          {isReplaceShown ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
      )}
      <div className={styles.rows}>
        <div className={styles.row}>
          <div
            className={styles.field}
            data-invalid={query.search !== '' && !query.valid ? '' : undefined}
          >
            <input
              ref={findInputRef}
              // 编辑器在查找栏已打开时按 Ctrl+F，会找带这个属性的输入框来聚焦。
              {...{ 'main-field': 'true' }}
              className={styles.input}
              value={query.search}
              placeholder={t('editorFind')}
              aria-label={t('editorFind')}
              spellCheck={false}
              onChange={(event) => updateQuery({ search: event.currentTarget.value })}
              onKeyDown={(event) => handleKeyDown(event, false)}
            />
            <Toggle
              label={t('editorMatchCase')}
              icon={<CaseSensitive size={16} aria-hidden />}
              isPressed={query.caseSensitive}
              onPressedChange={(isPressed) => updateQuery({ caseSensitive: isPressed })}
            />
            <Toggle
              label={t('editorByWord')}
              icon={<WholeWord size={16} aria-hidden />}
              isPressed={query.wholeWord}
              onPressedChange={(isPressed) => updateQuery({ wholeWord: isPressed })}
            />
            <Toggle
              label={t('editorRegexp')}
              icon={<Regex size={16} aria-hidden />}
              isPressed={query.regexp}
              onPressedChange={(isPressed) => updateQuery({ regexp: isPressed })}
            />
          </div>
          <span className={styles.count} aria-live="polite">
            {getCountText()}
          </span>
          <IconButton
            size="small"
            icon={<ArrowUp size={16} />}
            label={t('editorPrevious')}
            disabled={!hasMatches}
            onClick={() => findPrevious(view)}
          />
          <IconButton
            size="small"
            icon={<ArrowDown size={16} />}
            label={t('editorNext')}
            disabled={!hasMatches}
            onClick={() => findNext(view)}
          />
          <IconButton
            size="small"
            icon={<X size={16} />}
            label={t('close')}
            onClick={() => closeSearchPanel(view)}
          />
        </div>
        {isReplaceShown ? (
          <div className={styles.row}>
            <div className={styles.field}>
              <input
                ref={replaceInputRef}
                className={styles.input}
                value={query.replace}
                placeholder={t('editorReplace')}
                aria-label={t('editorReplace')}
                spellCheck={false}
                onChange={(event) => updateQuery({ replace: event.currentTarget.value })}
                onKeyDown={(event) => handleKeyDown(event, true)}
              />
            </div>
            <IconButton
              size="small"
              icon={<Replace size={16} />}
              label={t('editorReplaceOne')}
              disabled={!hasMatches}
              onClick={() => replaceNext(view)}
            />
            <IconButton
              size="small"
              icon={<ReplaceAll size={16} />}
              label={t('editorReplaceAll')}
              disabled={!hasMatches}
              onClick={() => replaceAll(view)}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
