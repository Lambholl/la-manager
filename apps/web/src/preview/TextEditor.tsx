import { closeBrackets } from '@codemirror/autocomplete'
import { history } from '@codemirror/commands'
import {
  HighlightStyle,
  LanguageDescription,
  bracketMatching,
  foldGutter,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import {
  highlightSelectionMatches,
  openSearchPanel,
  search,
  setSearchQuery,
} from '@codemirror/search'
import { Compartment, EditorState } from '@codemirror/state'
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { vscodeKeymap } from '@replit/codemirror-vscode-keymap'
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { ReactElement, Ref } from 'react'
import { createPortal } from 'react-dom'
import type { MessageArgs, MessageKey, Translate } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { ChoiceMenu } from '../components/ChoiceMenu.tsx'
import type { ChoiceMenuOption } from '../components/ChoiceMenu.tsx'
import { SearchPanel } from './SearchPanel.tsx'
import styles from './TextEditor.module.css'

/** TextEditor 的参数。 */
export interface TextEditorProps {
  /** 编辑器创建时的内容。这个值、fileName、readOnly、label 或界面语言变化时重新创建编辑器，撤销记录随之清空。 */
  initialContent: string
  /** 按扩展名选择语法高亮。 */
  fileName: string
  readOnly: boolean
  /** 无障碍名称。 */
  label: string
  /**
   * 用户修改内容或在状态栏改换行符、BOM 后，以保存时应写入的全部内容触发。换行符默认是 initialContent 里
   * 出现次数多的一种（LF 或 CRLF），BOM 默认跟随 initialContent。
   */
  onChange: (content: string) => void
  ref?: Ref<TextEditorHandle>
}

/** 从编辑器外操作编辑器。 */
export interface TextEditorHandle {
  /** 打开查找栏并聚焦查找框；已经打开时只聚焦。 */
  openSearch: () => void
}

type PlainMessageKey = {
  [K in MessageKey]: MessageArgs<K> extends [] ? K : never
}[MessageKey]

// CodeMirror 和 VS Code 键位里用到的界面文字，键是 CodeMirror 的英文原文。查找栏用的是 SearchPanel 自己的文案。
const PHRASE_KEYS: Readonly<Record<string, PlainMessageKey>> = {
  close: 'close',
  'current match': 'editorCurrentMatch',
  'on line': 'editorOnLine',
  'replaced $ matches': 'editorReplacedMatches',
  'replaced match on line $': 'editorReplacedOnLine',
  'Go to line': 'editorGoToLine',
  go: 'editorGo',
  'Control character': 'editorControlCharacter',
  'Selection deleted': 'editorSelectionDeleted',
  Completions: 'editorCompletions',
  'folded code': 'editorFoldedCode',
  unfold: 'editorUnfold',
  to: 'editorTo',
  'Fold line': 'editorFoldLine',
  'Unfold line': 'editorUnfoldLine',
  'Folded lines': 'editorFoldedLines',
  'Unfolded lines': 'editorUnfoldedLines',
  Diagnostics: 'editorDiagnostics',
  'No diagnostics': 'editorNoDiagnostics',
}

function getPhrases(t: Translate): Record<string, string> {
  return Object.fromEntries(Object.entries(PHRASE_KEYS).map(([phrase, key]) => [phrase, t(key)]))
}

const highlightStyle = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.operatorKeyword, tags.modifier, tags.controlKeyword],
    color: 'var(--color-syntax-keyword)',
  },
  {
    tag: [tags.string, tags.special(tags.string), tags.regexp, tags.character],
    color: 'var(--color-syntax-string)',
  },
  {
    tag: [tags.number, tags.bool, tags.null, tags.atom, tags.unit],
    color: 'var(--color-syntax-number)',
  },
  { tag: tags.comment, color: 'var(--color-syntax-comment)', fontStyle: 'italic' },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.macroName],
    color: 'var(--color-syntax-function)',
  },
  {
    tag: [tags.typeName, tags.className, tags.namespace, tags.tagName],
    color: 'var(--color-syntax-type)',
  },
  {
    tag: [tags.propertyName, tags.attributeName, tags.labelName],
    color: 'var(--color-syntax-property)',
  },
  {
    tag: [tags.meta, tags.processingInstruction, tags.annotation],
    color: 'var(--color-syntax-meta)',
  },
  { tag: tags.heading, color: 'var(--color-syntax-keyword)', fontWeight: '600' },
  { tag: tags.link, color: 'var(--color-syntax-function)', textDecoration: 'underline' },
  { tag: tags.url, color: 'var(--color-syntax-function)' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strong, fontWeight: '600' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.invalid, color: 'var(--color-danger)' },
])

// CodeMirror 的主题样式比外部样式表优先，所以颜色写在这里，取值仍然只用主题变量。
const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--color-text)',
    backgroundColor: 'transparent',
    fontSize: '0.875rem',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    fontVariantLigatures: 'common-ligatures contextual',
    lineHeight: '1.6',
  },
  '.cm-content': { caretColor: 'var(--color-accent)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--color-accent)', borderLeftWidth: '2px' },
  '.cm-gutters': {
    color: 'var(--color-text-muted)',
    backgroundColor: 'transparent',
    border: 'none',
  },
  '.cm-activeLine, .cm-activeLineGutter': {
    backgroundColor: 'var(--color-editor-active-line)',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: 'var(--color-editor-selection)' },
  '.cm-selectionMatch, .cm-searchMatch': { backgroundColor: 'var(--color-editor-match)' },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'var(--color-editor-match-current)',
  },
  '&.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--color-editor-match)',
    outline: '1px solid var(--color-text-muted)',
  },
  '&.cm-focused .cm-nonmatchingBracket': { color: 'var(--color-danger)' },
  '.cm-foldPlaceholder': {
    color: 'var(--color-text-muted)',
    backgroundColor: 'var(--color-surface)',
    border: 'none',
    borderRadius: 'var(--radius-xs)',
    padding: '0 0.375rem',
  },
  '.cm-tooltip': {
    color: 'var(--color-text)',
    backgroundColor: 'var(--color-surface)',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--shadow-popup)',
  },
  '.cm-panels': { color: 'var(--color-text)', backgroundColor: 'var(--color-surface)' },
  '.cm-panels.cm-panels-top': { borderBottom: 'none', boxShadow: 'var(--shadow-popup)' },
  '.cm-panels.cm-panels-bottom': { borderTop: 'none', boxShadow: 'var(--shadow-popup)' },
  '.cm-panel.cm-gotoLine': {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '0.375rem',
    padding: '0.5rem 2.5rem 0.5rem 0.75rem',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.8125rem',
  },
  '.cm-panel.cm-gotoLine [name=close]': {
    top: '0.5rem',
    right: '0.5rem',
    width: '1.75rem',
    height: '1.75rem',
    borderRadius: 'var(--radius-full)',
    color: 'var(--color-text-muted)',
    fontSize: '1.25rem',
  },
  '.cm-textfield': {
    minWidth: '10rem',
    margin: 0,
    padding: '0.25rem 0.5rem',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--color-text)',
    backgroundColor: 'var(--color-surface-sunken)',
    boxShadow: 'var(--shadow-sunken-sm)',
    font: 'inherit',
  },
  '.cm-textfield:focus-visible': {
    outline: 'none',
    boxShadow: 'var(--shadow-sunken-sm), var(--shadow-focus-glow)',
  },
  '.cm-button': {
    margin: 0,
    padding: '0.25rem 0.625rem',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--color-text)',
    backgroundColor: 'var(--color-surface)',
    backgroundImage: 'none',
    boxShadow: 'var(--shadow-raised-sm)',
    font: 'inherit',
    cursor: 'pointer',
  },
  '.cm-button:active': { backgroundImage: 'none', boxShadow: 'var(--shadow-pressed)' },
  '.cm-button:focus-visible': { outline: '2px solid var(--color-focus-ring)' },
})

/** 状态栏显示的光标位置和字数。换行算一个字符。 */
interface CursorStatus {
  /** 主光标所在的行和列，从 1 开始；列按字符数算。 */
  line: number
  column: number
  /** 全部选区的字符数之和。 */
  selectedCount: number
  totalCount: number
}

function getCursorStatus(state: EditorState): CursorStatus {
  const { head } = state.selection.main
  const line = state.doc.lineAt(head)
  return {
    line: line.number,
    column: head - line.from + 1,
    selectedCount: state.selection.ranges.reduce((sum, range) => sum + range.to - range.from, 0),
    totalCount: state.doc.length,
  }
}

const BOM = '\uFEFF'

/** 保存时写回的换行符和是否在开头加 BOM；编码固定为 UTF-8。 */
interface TextFormat {
  lineBreak: '\n' | '\r\n'
  hasBom: boolean
}

/** 按 content 开头有没有 BOM、哪种换行出现次数多（没有换行时为 LF）得出格式。 */
function detectFormat(content: string): TextFormat {
  const lineFeedCount = content.split('\n').length - 1
  const crlfCount = content.split('\r\n').length - 1
  return {
    lineBreak: crlfCount > lineFeedCount - crlfCount ? '\r\n' : '\n',
    hasBom: content.startsWith(BOM),
  }
}

// CodeMirror 读入时认 LF、CRLF 和 CR 三种换行，取出内容时默认一律用 LF；这里按 format 换回去，
// 保存时不会把 CRLF 文件整个改成 LF。混用两种换行的文件统一成多的一种。
function serialize(state: EditorState, format: TextFormat): string {
  const text = state.doc.sliceString(0, state.doc.length, format.lineBreak)
  return format.hasBom ? BOM + text : text
}

interface StatusChoiceProps<TValue extends string> {
  label: string
  value: TValue
  options: readonly ChoiceMenuOption<TValue>[]
  /** 为 true 时只显示当前值，不能切换。 */
  readOnly: boolean
  onValueChange: (value: TValue) => void
}

// 状态栏里可切换的一项：显示当前值，点击弹出单选菜单。
function StatusChoice<TValue extends string>({
  label,
  value,
  options,
  readOnly,
  onValueChange,
}: StatusChoiceProps<TValue>): ReactElement {
  const current = options.find((option) => option.value === value)?.label ?? value
  if (readOnly) {
    return <span>{current}</span>
  }
  return (
    <ChoiceMenu
      trigger={
        <button type="button" className={styles.statusButton} title={label}>
          {current}
        </button>
      }
      label={label}
      value={value}
      options={options}
      align="end"
      onValueChange={onValueChange}
    />
  )
}

/** 打开着的查找栏：CodeMirror 给的面板元素，SearchPanel 渲染进去。 */
interface OpenSearchPanel {
  element: HTMLElement
  view: EditorView
  state: EditorState
}

/**
 * 显示文本编辑器：VS Code 键位，按文件扩展名高亮，界面文字跟随界面语言。
 * 底部状态栏显示光标的行和列、选中和全部的字符数、编码和换行符；可编辑时编码和换行符可以切换。
 * 编辑器不受控：只在创建时读 initialContent，之后的修改通过 onChange 告知。
 */
export function TextEditor({
  initialContent,
  fileName,
  readOnly,
  label,
  onChange,
  ref,
}: TextEditorProps): ReactElement {
  const t = useTranslate()
  // 存成 state：元素挂载后要触发创建编辑器的 effect。
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const onChangeRef = useRef(onChange)
  const viewRef = useRef<EditorView | null>(null)
  const [searchPanel, setSearchPanel] = useState<OpenSearchPanel | null>(null)
  const [isReplaceOpen, setIsReplaceOpen] = useState(false)
  const [shouldFocusReplace, setShouldFocusReplace] = useState(false)
  const handleReplaceFocused = useCallback(() => setShouldFocusReplace(false), [])
  const [cursorStatus, setCursorStatus] = useState<CursorStatus | null>(null)
  const [formatState, setFormatState] = useState(() => ({
    source: initialContent,
    format: detectFormat(initialContent),
  }))
  if (formatState.source !== initialContent) {
    setFormatState({ source: initialContent, format: detectFormat(initialContent) })
  }
  const { format } = formatState
  const formatRef = useRef(format)

  useLayoutEffect(() => {
    onChangeRef.current = onChange
    formatRef.current = format
  })

  useImperativeHandle(
    ref,
    () => ({
      openSearch: () => {
        if (viewRef.current !== null) {
          openSearchPanel(viewRef.current)
        }
      },
    }),
    [],
  )

  useEffect(() => {
    if (container === null) {
      return
    }
    const language = new Compartment()
    const view = new EditorView({
      parent: container,
      state: EditorState.create({
        // BOM 不进编辑器，免得显示成特殊字符、算进列号；保存时按 format 加回去。
        doc: initialContent.startsWith(BOM) ? initialContent.slice(BOM.length) : initialContent,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          syntaxHighlighting(highlightStyle),
          bracketMatching(),
          closeBrackets(),
          rectangularSelection(),
          crosshairCursor(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          search({
            top: true,
            // 和 VS Code 一样按字面查找，不把查找框里的 \n、\t 当作换行和制表符。
            literal: true,
            // 查找栏换成 SearchPanel：CodeMirror 只提供面板元素，内容由 React 渲染进去。
            createPanel: (panelView) => {
              const element = document.createElement('div')
              return {
                dom: element,
                top: true,
                mount: () => setSearchPanel({ element, view: panelView, state: panelView.state }),
                update: (update) => {
                  if (
                    update.docChanged ||
                    update.selectionSet ||
                    update.transactions.some((transaction) =>
                      transaction.effects.some((effect) => effect.is(setSearchQuery)),
                    )
                  ) {
                    setSearchPanel({ element, view: panelView, state: update.state })
                  }
                },
                destroy: () => setSearchPanel(null),
              }
            },
          }),
          keymap.of([
            {
              // VS Code 打开替换的键位；不绑定时 Chrome 会打开历史记录。
              key: 'Mod-h',
              mac: 'Mod-Alt-f',
              run: (target) => {
                if (!target.state.readOnly) {
                  setIsReplaceOpen(true)
                  setShouldFocusReplace(true)
                }
                return openSearchPanel(target)
              },
              preventDefault: true,
            },
          ]),
          keymap.of(vscodeKeymap),
          language.of([]),
          EditorState.readOnly.of(readOnly),
          EditorState.phrases.of(getPhrases(t)),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          editorTheme,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(serialize(update.state, formatRef.current))
            }
            if (update.docChanged || update.selectionSet) {
              setCursorStatus(getCursorStatus(update.state))
            }
          }),
        ],
      }),
    })
    viewRef.current = view
    setCursorStatus(getCursorStatus(view.state))
    let isDestroyed = false
    LanguageDescription.matchFilename(languages, fileName)
      ?.load()
      .then(
        (support) => {
          if (!isDestroyed) {
            view.dispatch({ effects: language.reconfigure(support) })
          }
        },
        // 语法包按需从服务器加载，加载失败时不影响编辑，只是没有高亮。
        () => undefined,
      )
    if (!readOnly) {
      view.focus()
    }
    return () => {
      isDestroyed = true
      viewRef.current = null
      view.destroy()
    }
  }, [container, initialContent, fileName, readOnly, label, t])

  function changeFormat(change: Partial<TextFormat>): void {
    const next = { ...format, ...change }
    setFormatState({ source: initialContent, format: next })
    if (viewRef.current !== null) {
      onChangeRef.current(serialize(viewRef.current.state, next))
    }
  }

  return (
    <div className={styles.root}>
      <div ref={setContainer} className={styles.editor}>
        {searchPanel === null
          ? null
          : createPortal(
              <SearchPanel
                view={searchPanel.view}
                state={searchPanel.state}
                readOnly={readOnly}
                isReplaceOpen={isReplaceOpen}
                onReplaceOpenChange={setIsReplaceOpen}
                shouldFocusReplace={shouldFocusReplace}
                onReplaceFocused={handleReplaceFocused}
              />,
              searchPanel.element,
            )}
      </div>
      {cursorStatus === null ? null : (
        <div className={styles.status}>
          <span>{t('editorCursorPosition', cursorStatus.line, cursorStatus.column)}</span>
          <span>
            {t(
              'editorCharacterCount',
              cursorStatus.selectedCount === 0 ? null : cursorStatus.selectedCount,
              cursorStatus.totalCount,
            )}
          </span>
          <StatusChoice
            label={t('editorEncoding')}
            value={format.hasBom ? 'utf8bom' : 'utf8'}
            options={[
              { value: 'utf8', label: t('editorEncodingUtf8') },
              { value: 'utf8bom', label: t('editorEncodingUtf8Bom') },
            ]}
            readOnly={readOnly}
            onValueChange={(value) => changeFormat({ hasBom: value === 'utf8bom' })}
          />
          <StatusChoice
            label={t('editorLineBreak')}
            value={format.lineBreak === '\r\n' ? 'crlf' : 'lf'}
            options={[
              { value: 'lf', label: t('editorLineBreakLf') },
              { value: 'crlf', label: t('editorLineBreakCrlf') },
            ]}
            readOnly={readOnly}
            onValueChange={(value) => changeFormat({ lineBreak: value === 'crlf' ? '\r\n' : '\n' })}
          />
        </div>
      )}
    </div>
  )
}
