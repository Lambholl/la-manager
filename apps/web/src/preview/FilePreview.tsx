import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import type { DialogRootChangeEventDetails } from '@base-ui/react/dialog'
import { Toast } from '@base-ui/react/toast'
import { getDirectLinkPath } from '@la-manager/shared'
import { Code, Download, Eye, FileQuestionMark, Save, Search, X } from 'lucide-react'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'
import { ApiError } from '../api/api-client.ts'
import { getErrorMessage } from '../api/error-message.ts'
import type { EntryLocation } from '../api/file-operations.ts'
import { readText, saveText } from '../api/text.ts'
import { Button } from '../components/Button.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { Dialog } from '../components/Dialog.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { useSession } from '../session/session-context.ts'
import { getPreviewKind } from './preview-kind.ts'
import type { TextEditorHandle } from './TextEditor.tsx'
import styles from './FilePreview.module.css'

// 编辑器、Markdown 渲染和 PDF 渲染的库体积大，打开对应的文件时才加载。
const TextEditor = lazy(() =>
  import('./TextEditor.tsx').then((module) => ({ default: module.TextEditor })),
)
const MarkdownView = lazy(() =>
  import('./MarkdownView.tsx').then((module) => ({ default: module.MarkdownView })),
)
const PdfViewer = lazy(() =>
  import('./PdfViewer.tsx').then((module) => ({ default: module.PdfViewer })),
)

/** FilePreview 的参数。 */
export interface FilePreviewProps {
  file: EntryLocation
  /** 文件名，决定预览方式。 */
  name: string
  /** 为 false 时文本只读。 */
  canEdit: boolean
  onDownload: () => void
  /** 每次保存成功后触发。 */
  onSaved: () => void
  /** 要关闭预览时触发；有未保存的修改时，用户确认放弃后才触发。 */
  onClose: () => void
}

/** 第 key 次读取文本的结果。 */
type TextResult =
  | { key: number; status: 'ready'; content: string; version: string }
  | { key: number; status: 'error'; error: unknown }

/** 文件在服务器上的内容和版本标识：读取时得到，保存后更新。 */
interface SavedText {
  key: number
  content: string
  version: string
}

function getParentPath(path: string): string {
  return path.split('/').slice(0, -1).join('/')
}

/**
 * 在整个窗口上显示一个文件：图片、视频、音频、PDF 和 Markdown 直接显示，其他文本文件在编辑器里打开，
 * 其余文件提示下载。canEdit 为 true 时可以编辑并保存文本；保存时文件已在别处修改，则询问覆盖还是重新加载。
 */
export function FilePreview({
  file,
  name,
  canEdit,
  onDownload,
  onSaved,
  onClose,
}: FilePreviewProps): ReactElement {
  const t = useTranslate()
  const { client } = useSession()
  const toastManager = Toast.useToastManager()
  const { root, path } = file
  const kind = getPreviewKind(name)
  const isText = kind === 'text' || kind === 'markdown'
  const directLink = getDirectLinkPath(root, path)
  // 每次读取文本加一；读取结果、保存结果和修改内容都记下所属的次数，重新读取后旧的值不再适用。
  const [loadCount, setLoadCount] = useState(0)
  const [textResult, setTextResult] = useState<TextResult | null>(null)
  const [saved, setSaved] = useState<SavedText | null>(null)
  const [draft, setDraft] = useState<{ key: number; content: string } | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [openDialog, setOpenDialog] = useState<'discard' | 'conflict' | null>(null)
  const [markdownMode, setMarkdownMode] = useState<'rendered' | 'source'>('rendered')
  // Markdown 第一次切到源码时才创建编辑器，之后切回预览只隐藏它，保留撤销记录和光标位置。
  const [hasShownSource, setHasShownSource] = useState(false)
  const [hasLoadError, setHasLoadError] = useState(false)
  const editorRef = useRef<TextEditorHandle>(null)

  useEffect(() => {
    if (!isText) {
      return
    }
    const controller = new AbortController()
    readText(client, { root, path }, controller.signal).then(
      ({ content, version }) =>
        setTextResult({ key: loadCount, status: 'ready', content, version }),
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setTextResult({ key: loadCount, status: 'error', error })
        }
      },
    )
    return () => controller.abort()
  }, [client, root, path, isText, loadCount])

  const text = textResult?.key === loadCount ? textResult : null
  const ready = text?.status === 'ready' ? text : null
  const baseline = saved?.key === loadCount ? saved : ready
  const content = draft?.key === loadCount ? draft.content : baseline?.content
  const isDirty = baseline !== null && content !== baseline.content
  const isEditorShown =
    ready !== null && (kind === 'text' || (kind === 'markdown' && markdownMode === 'source'))

  useEffect(() => {
    if (!isDirty) {
      return
    }
    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  function showSaveError(error: unknown): void {
    toastManager.add({
      title: t('saveFailed'),
      description: getErrorMessage(t, error),
      type: 'error',
    })
  }

  function save(version: string): void {
    if (content === undefined) {
      return
    }
    const key = loadCount
    const savingContent = content
    setIsSaving(true)
    saveText(client, file, savingContent, version).then(
      (result) => {
        setSaved({ key, content: savingContent, version: result.version })
        setIsSaving(false)
        toastManager.add({ title: t('saved') })
        onSaved()
      },
      (error: unknown) => {
        setIsSaving(false)
        if (error instanceof ApiError && error.code === 'FILE_MODIFIED') {
          setOpenDialog('conflict')
        } else {
          showSaveError(error)
        }
      },
    )
  }

  function handleSave(): void {
    if (canEdit && baseline !== null && isDirty && !isSaving) {
      save(baseline.version)
    }
  }

  function handleOverwrite(): void {
    setOpenDialog(null)
    setIsSaving(true)
    // 用文件当前的版本标识保存，后端就不再报告冲突。
    readText(client, file).then(
      ({ version }) => save(version),
      (error: unknown) => {
        setIsSaving(false)
        showSaveError(error)
      },
    )
  }

  function handleReload(): void {
    setOpenDialog(null)
    setLoadCount((count) => count + 1)
  }

  function requestClose(): void {
    if (isDirty) {
      setOpenDialog('discard')
    } else {
      onClose()
    }
  }

  function handleOpenChange(isOpen: boolean, details: DialogRootChangeEventDetails): void {
    // 编辑器用 Esc 关闭搜索面板等时会阻止默认行为，这时 Esc 不关闭预览。
    if (!isOpen && !(details.reason === 'escape-key' && details.event.defaultPrevented)) {
      requestClose()
    }
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 's'
    ) {
      // 浏览器默认会另存整个页面，这里换成保存正在编辑的文件。
      event.preventDefault()
      handleSave()
    }
  }

  function handleMarkdownModeChange(mode: 'rendered' | 'source'): void {
    setMarkdownMode(mode)
    if (mode === 'source') {
      setHasShownSource(true)
    }
  }

  function renderNotice(message: string): ReactElement {
    return (
      <div className={styles.notice}>
        <span className={styles.noticeIcon}>
          <FileQuestionMark size={28} aria-hidden />
        </span>
        <p>{message}</p>
        <Button icon={<Download size={16} aria-hidden />} onClick={onDownload}>
          {t('download')}
        </Button>
      </div>
    )
  }

  function renderText(): ReactElement {
    if (text === null) {
      return <StatusPanel status="loading" />
    }
    if (text.status === 'error') {
      const code = text.error instanceof ApiError ? text.error.code : null
      if (code === 'FILE_TOO_LARGE') {
        return renderNotice(t('previewTooLarge'))
      }
      if (code === 'NOT_TEXT') {
        return renderNotice(t('previewUnsupported'))
      }
      return (
        <StatusPanel
          status="error"
          title={t('previewLoadFailed')}
          detail={getErrorMessage(t, text.error)}
          onRetry={() => setLoadCount((count) => count + 1)}
        />
      )
    }
    const isRendered = kind === 'markdown' && markdownMode === 'rendered'
    const baseUrl = new URL(
      `${getDirectLinkPath(root, getParentPath(path))}/`,
      window.location.href,
    ).href
    return (
      <Suspense fallback={<StatusPanel status="loading" />}>
        {isRendered ? (
          <div className={styles.scroll}>
            <MarkdownView source={content ?? text.content} baseUrl={baseUrl} />
          </div>
        ) : null}
        {kind === 'text' || hasShownSource ? (
          <div className={styles.editorFrame} hidden={isRendered}>
            <TextEditor
              ref={editorRef}
              key={loadCount}
              initialContent={text.content}
              fileName={name}
              readOnly={!canEdit}
              label={t('fileContent', name)}
              onChange={(next) => setDraft({ key: loadCount, content: next })}
            />
          </div>
        ) : null}
      </Suspense>
    )
  }

  function renderBody(): ReactElement {
    switch (kind) {
      case 'image':
        return hasLoadError ? (
          renderNotice(t('previewMediaFailed'))
        ) : (
          <div className={styles.media}>
            <img src={directLink} alt={name} onError={() => setHasLoadError(true)} />
          </div>
        )
      case 'video':
      case 'audio': {
        if (hasLoadError) {
          return renderNotice(t('previewMediaFailed'))
        }
        const Media = kind
        return (
          <div className={styles.media}>
            <Media
              src={directLink}
              controls
              preload="metadata"
              aria-label={name}
              onError={() => setHasLoadError(true)}
            />
          </div>
        )
      }
      case 'pdf':
        return hasLoadError ? (
          renderNotice(t('previewPdfFailed'))
        ) : (
          <Suspense fallback={<StatusPanel status="loading" />}>
            <PdfViewer url={directLink} onError={() => setHasLoadError(true)} />
          </Suspense>
        )
      case 'binary':
        return renderNotice(t('previewUnsupported'))
      case 'markdown':
      case 'text':
        return renderText()
    }
  }

  return (
    <BaseDialog.Root open onOpenChange={handleOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Popup className={styles.popup} onKeyDown={handleKeyDown}>
          <header className={styles.header}>
            <BaseDialog.Title className={styles.title}>{name}</BaseDialog.Title>
            {isDirty ? <span className={styles.status}>{t('unsavedChanges')}</span> : null}
            <div className={styles.actions}>
              {kind === 'markdown' && ready !== null ? (
                <SegmentedControl
                  label={t('previewMode')}
                  value={markdownMode}
                  options={[
                    {
                      value: 'rendered',
                      label: t('previewRendered'),
                      icon: <Eye size={16} />,
                      isIconOnly: true,
                    },
                    {
                      value: 'source',
                      label: t('previewSource'),
                      icon: <Code size={16} />,
                      isIconOnly: true,
                    },
                  ]}
                  onValueChange={handleMarkdownModeChange}
                />
              ) : null}
              {isEditorShown ? (
                // 手机没有键盘快捷键，只能从这里打开查找栏。
                <IconButton
                  icon={<Search size={18} />}
                  label={t('editorFind')}
                  onClick={() => editorRef.current?.openSearch()}
                />
              ) : null}
              {canEdit && ready !== null ? (
                <Button
                  variant="primary"
                  size="small"
                  className={styles.save}
                  icon={<Save size={16} aria-hidden />}
                  disabled={!isDirty || isSaving}
                  onClick={handleSave}
                >
                  <span className={styles.saveLabel}>{isSaving ? t('saving') : t('save')}</span>
                </Button>
              ) : null}
              <IconButton
                icon={<Download size={18} />}
                label={t('download')}
                onClick={onDownload}
              />
              <IconButton icon={<X size={18} />} label={t('close')} onClick={requestClose} />
            </div>
          </header>
          <div className={styles.body}>{renderBody()}</div>
          <ConfirmDialog
            open={openDialog === 'discard'}
            title={t('discardChangesTitle')}
            description={t('discardChangesDescription')}
            confirmLabel={t('discardChanges')}
            isDanger
            onResolve={(isConfirmed) => {
              setOpenDialog(null)
              if (isConfirmed) {
                onClose()
              }
            }}
          />
          <Dialog
            open={openDialog === 'conflict'}
            onOpenChange={(isOpen) => {
              if (!isOpen) {
                setOpenDialog(null)
              }
            }}
            title={t('saveConflictTitle')}
            description={t('saveConflictDescription')}
            actions={
              <>
                <Button onClick={() => setOpenDialog(null)}>{t('cancel')}</Button>
                <Button onClick={handleReload}>{t('reloadFile')}</Button>
                <Button variant="danger" onClick={handleOverwrite}>
                  {t('overwrite')}
                </Button>
              </>
            }
          />
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
