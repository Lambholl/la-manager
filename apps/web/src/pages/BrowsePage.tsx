import {
  SEARCH_ROUTE,
  canAccessRoot,
  getRootRoutePath,
  searchResponseSchema,
} from '@la-manager/shared'
import type { RowSelectionState } from '@tanstack/react-table'
import { Toast } from '@base-ui/react/toast'
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CheckCheck,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Download,
  FileArchive,
  FilePlus,
  FileUp,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  FolderUp,
  LayoutGrid,
  Link,
  List,
  ListOrdered,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  SquareCheck,
  SquareX,
  Trash,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, ReactElement, SyntheticEvent } from 'react'
import { useLocation } from 'wouter'
import { useSearch } from 'wouter/use-browser-location'
import type { ApiClient } from '../api/api-client.ts'
import { getErrorMessage } from '../api/error-message.ts'
import { listEntries } from '../api/file-operations.ts'
import type { EntryLocation } from '../api/file-operations.ts'
import { ContextMenu } from '../components/ContextMenu.tsx'
import { DropdownMenu } from '../components/DropdownMenu.tsx'
import { IconButton } from '../components/IconButton.tsx'
import type { MenuEntry } from '../components/menu-entry.ts'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { ClipboardBar } from '../files/ClipboardBar.tsx'
import { useClipboard } from '../files/clipboard-context.ts'
import { getNextSort, useFileTable } from '../files/file-table.ts'
import type { FileItem, FileRow, SortKey, SortState } from '../files/file-table.ts'
import { FileGrid } from '../files/FileGrid.tsx'
import { FileList } from '../files/FileList.tsx'
import { SearchForm } from '../files/SearchForm.tsx'
import { SelectionBar } from '../files/SelectionBar.tsx'
import type { MessageKey } from '../i18n/translate.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { Breadcrumbs } from '../layout/Breadcrumbs.tsx'
import { FilePreview } from '../preview/FilePreview.tsx'
import { TRASH_PATH, getBrowsePath, getSearchQuery } from '../routes.ts'
import type { BrowseTarget } from '../routes.ts'
import { useSession } from '../session/session-context.ts'
import { useUploadQueue } from '../uploads/upload-context.ts'
import { getInputSources, readDroppedSources } from '../uploads/upload-sources.ts'
import styles from './BrowsePage.module.css'
import { MainLayout } from './MainLayout.tsx'
import { useDownloadActions } from './use-download-actions.tsx'
import { useFileOperations } from './use-file-operations.tsx'
import type { OperationTarget } from './use-file-operations.tsx'

/** BrowsePage 的参数。 */
export interface BrowsePageProps {
  target: BrowseTarget
}

interface Listing {
  items: FileItem[]
  /** 搜索结果超过后端上限，只拿到了前面的部分。 */
  isTruncated: boolean
}

type ListingResult =
  | { key: string; status: 'ready'; listing: Listing }
  | { key: string; status: 'error'; error: unknown }

// 表格要求没有数据时也传同一个数组和对象，换成新的空值会让它重新计算。
const NO_ITEMS: FileItem[] = []
const NO_SELECTION: RowSelectionState = {}

const SORT_KEYS: readonly SortKey[] = ['name', 'size', 'modified']
const SORT_LABELS: Readonly<Record<SortKey, MessageKey>> = {
  name: 'columnName',
  size: 'columnSize',
  modified: 'columnModified',
}

function splitPath(path: string): string[] {
  return path === '' ? [] : path.split('/')
}

function getParentPath(path: string): string {
  return splitPath(path).slice(0, -1).join('/')
}

function isFileDrag(event: DragEvent): boolean {
  return event.dataTransfer.types.includes('Files')
}

async function loadListing(
  client: ApiClient,
  rootName: string,
  path: string,
  query: string,
  signal: AbortSignal,
): Promise<Listing> {
  if (query === '') {
    const entries = await listEntries(client, { root: rootName, path }, signal)
    return {
      items: entries.map((entry) => ({
        ...entry,
        path: path === '' ? entry.name : `${path}/${entry.name}`,
      })),
      isTruncated: false,
    }
  }
  const { results, isTruncated } = await client.requestJson(
    'GET',
    getRootRoutePath(SEARCH_ROUTE, rootName),
    searchResponseSchema,
    { query: { path, query }, signal },
  )
  return { items: results, isTruncated }
}

/**
 * 显示一个文件夹里的条目，地址里的根目录名和路径决定显示哪个文件夹；
 * 地址带搜索关键词时，显示这个文件夹及子文件夹里名称包含关键词的条目。
 */
export function BrowsePage({ target }: BrowsePageProps): ReactElement {
  const t = useTranslate()
  const { session, roots, client } = useSession()
  const [, navigate] = useLocation()
  const query = getSearchQuery(useSearch())
  const { rootName, segments } = target
  const path = segments.join('/')
  const root = roots.find((candidate) => candidate.name === rootName)
  const canSearch =
    root !== undefined &&
    canAccessRoot(session.identity, 'search', root.isPublic, session.permissionSettings)
  const canWrite =
    root !== undefined &&
    canAccessRoot(session.identity, 'write', root.isPublic, session.permissionSettings)
  const canArchive =
    root !== undefined &&
    canAccessRoot(session.identity, 'archive', root.isPublic, session.permissionSettings)
  const canCreateLinks =
    root !== undefined &&
    canAccessRoot(
      session.identity,
      'createDownloadLinks',
      root.isPublic,
      session.permissionSettings,
    )
  // 访客的会话没有这个字段；访客不能写入，也就用不到它。
  const isTrashEnabled = session.identity === 'admin' && session.isTrashEnabled
  const folder: EntryLocation = { root: rootName, path }
  const { clipboard, setClipboard } = useClipboard()
  // 换了文件夹或关键词，或者刷新时，旧的结果和选中状态都不再适用；按 key 区分，不在 effect 里清空。
  const [reloadCount, setReloadCount] = useState(0)
  const requestKey = `${reloadCount}:${rootName}/${path}?${query}`
  const [result, setResult] = useState<ListingResult | null>(null)
  const [selection, setSelection] = useState({ key: '', rowSelection: NO_SELECTION })
  const [sort, setSort] = useState<SortState>({ key: 'name', direction: 'ascending' })
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  // 右键或长按的条目，在按下时记下，菜单按它生成；按在空白处时为 null。
  const [menuTargetId, setMenuTargetId] = useState<string | null>(null)
  const toastManager = Toast.useToastManager()
  const uploadQueue = useUploadQueue()
  const downloads = useDownloadActions()
  // 存成 state：菜单项在渲染时生成，渲染期间不能读 ref。
  const [fileInput, setFileInput] = useState<HTMLInputElement | null>(null)
  const [folderInput, setFolderInput] = useState<HTMLInputElement | null>(null)
  const canUpload = canWrite && query === ''
  const [isDropTarget, setIsDropTarget] = useState(false)
  // 拖动经过子元素时 dragenter 和 dragleave 成对触发，计数归零才是真正离开了放置区域。
  const dragDepthRef = useRef(0)
  const [previewFile, setPreviewFile] = useState<OperationTarget | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    loadListing(client, rootName, path, query, controller.signal).then(
      (listing) => setResult({ key: requestKey, status: 'ready', listing }),
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, status: 'error', error })
        }
      },
    )
    return () => controller.abort()
  }, [client, rootName, path, query, requestKey])

  // 上传到当前文件夹或它的上级（上传文件夹时会新建子文件夹）的一批文件结束后，重新读取列表。
  useEffect(
    () =>
      uploadQueue.subscribeBatchFinished((uploadFolder) => {
        if (
          uploadFolder.root === rootName &&
          (uploadFolder.path === '' ||
            path === uploadFolder.path ||
            path.startsWith(`${uploadFolder.path}/`))
        ) {
          setReloadCount((count) => count + 1)
        }
      }),
    [uploadQueue, rootName, path],
  )

  const current = result?.key === requestKey ? result : null
  const table = useFileTable({
    items: current?.status === 'ready' ? current.listing.items : NO_ITEMS,
    sort,
    rowSelection: selection.key === requestKey ? selection.rowSelection : NO_SELECTION,
    onRowSelectionChange: (rowSelection) => setSelection({ key: requestKey, rowSelection }),
  })
  const rows = table.getRowModel().rows
  const selectedRows = table.getSelectedRowModel().rows
  const selectedCount = selectedRows.length
  const operations = useFileOperations({
    client,
    isTrashEnabled,
    roots: roots.map(({ name }) => name),
    onChanged: () => setReloadCount((count) => count + 1),
    onOpenTrash: () => navigate(TRASH_PATH),
  })

  function clearSelection(): void {
    setSelection({ key: requestKey, rowSelection: NO_SELECTION })
  }

  function reload(): void {
    setReloadCount((count) => count + 1)
  }

  function handleOpen(item: FileItem): void {
    if (item.kind === 'directory') {
      navigate(getBrowsePath(rootName, splitPath(item.path)))
    } else if (item.kind === 'file') {
      setPreviewFile({ root: rootName, path: item.path, name: item.name, kind: item.kind })
    }
  }

  function toTarget(row: FileRow): OperationTarget {
    const { path: itemPath, name, kind } = row.original
    return { root: rootName, path: itemPath, name, kind }
  }

  // 右键选中的条目之一时，操作对全部选中的条目；否则只对右键的这一项。
  function getTargets(row: FileRow): OperationTarget[] {
    return row.getIsSelected() && selectedCount > 1 ? selectedRows.map(toTarget) : [toTarget(row)]
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget
    if (input.files !== null) {
      uploadQueue.enqueue(folder, getInputSources(input.files))
    }
    // 清空后再次选同一批文件也会触发 change。
    input.value = ''
  }

  function handleDragEnter(event: DragEvent): void {
    if (!canUpload || !isFileDrag(event)) {
      return
    }
    event.preventDefault()
    dragDepthRef.current += 1
    setIsDropTarget(true)
  }

  function handleDragOver(event: DragEvent): void {
    if (canUpload && isFileDrag(event)) {
      // 不阻止默认行为时浏览器不触发 drop，而是直接打开拖进来的文件。
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }

  function handleDragLeave(event: DragEvent): void {
    if (!canUpload || !isFileDrag(event)) {
      return
    }
    dragDepthRef.current -= 1
    if (dragDepthRef.current === 0) {
      setIsDropTarget(false)
    }
  }

  function handleDrop(event: DragEvent): void {
    if (!canUpload || !isFileDrag(event)) {
      return
    }
    event.preventDefault()
    dragDepthRef.current = 0
    setIsDropTarget(false)
    const uploadFolder = folder
    readDroppedSources(event.dataTransfer).then(
      (sources) => uploadQueue.enqueue(uploadFolder, sources),
      () => toastManager.add({ title: t('uploadReadFailed'), type: 'error' }),
    )
  }

  // 打包下载要求条目在同一个文件夹里；只选了一个文件夹时打包这个文件夹本身，zip 以它命名。
  function getArchiveSource(
    targets: readonly OperationTarget[],
  ): { folder: EntryLocation; names?: string[] } | null {
    const [first] = targets
    if (first === undefined) {
      return null
    }
    if (targets.length === 1 && first.kind === 'directory') {
      return { folder: { root: rootName, path: first.path } }
    }
    const parentPath = getParentPath(first.path)
    if (targets.some((target) => getParentPath(target.path) !== parentPath)) {
      return null
    }
    return {
      folder: { root: rootName, path: parentPath },
      names: targets.map((target) => target.name),
    }
  }

  function getDownloadEntries(targets: readonly OperationTarget[]): MenuEntry[] {
    const [onlyTarget] = targets
    if (targets.length === 1 && onlyTarget !== undefined && onlyTarget.kind !== 'directory') {
      if (onlyTarget.kind !== 'file') {
        return []
      }
      return [
        {
          kind: 'item',
          key: 'download',
          label: t('download'),
          icon: Download,
          onSelect: () => downloads.downloadFile(onlyTarget),
        },
        {
          kind: 'item',
          key: 'copyLink',
          label: t('copyLink'),
          icon: Link,
          onSelect: () => downloads.copyLink(onlyTarget),
        },
      ]
    }
    const archiveSource = canArchive ? getArchiveSource(targets) : null
    return [
      ...(archiveSource === null
        ? []
        : [
            {
              kind: 'item' as const,
              key: 'downloadArchive',
              label: t('downloadArchive'),
              icon: FileArchive,
              onSelect: () => downloads.downloadArchive(archiveSource.folder, archiveSource.names),
            },
          ]),
      ...(canCreateLinks
        ? [
            {
              kind: 'item' as const,
              key: 'downloadLinks',
              label: t('downloadLinks'),
              icon: ListOrdered,
              onSelect: () =>
                downloads.showDownloadLinks(
                  rootName,
                  targets.map((target) => target.path),
                ),
            },
          ]
        : []),
    ]
  }

  function putInClipboard(mode: 'cut' | 'copy', targets: readonly OperationTarget[]): void {
    setClipboard({ mode, items: targets })
    clearSelection()
  }

  function paste(): void {
    if (clipboard === null) {
      return
    }
    // 剪切的条目粘贴后就不在原处了，剪贴板随即清空；复制的条目可以接着粘贴到别处。
    if (clipboard.mode === 'cut') {
      setClipboard(null)
    }
    operations.transfer(clipboard.mode === 'cut' ? 'move' : 'copy', clipboard.items, folder)
  }

  function getWriteEntries(targets: readonly OperationTarget[]): MenuEntry[] {
    const [onlyTarget] = targets
    return [
      ...(targets.length === 1 && onlyTarget !== undefined
        ? [
            {
              kind: 'item' as const,
              key: 'rename',
              label: t('rename'),
              icon: Pencil,
              onSelect: () => operations.startRename(onlyTarget),
            },
          ]
        : []),
      {
        kind: 'item',
        key: 'cut',
        label: t('cut'),
        icon: Scissors,
        onSelect: () => putInClipboard('cut', targets),
      },
      {
        kind: 'item',
        key: 'copy',
        label: t('copy'),
        icon: Copy,
        onSelect: () => putInClipboard('copy', targets),
      },
      {
        kind: 'item',
        key: 'moveTo',
        label: t('moveTo'),
        icon: FolderInput,
        onSelect: () => operations.startTransfer('move', targets, folder),
      },
      {
        kind: 'item',
        key: 'copyTo',
        label: t('copyTo'),
        icon: CopyPlus,
        onSelect: () => operations.startTransfer('copy', targets, folder),
      },
    ]
  }

  function getDeleteEntries(targets: readonly OperationTarget[]): MenuEntry[] {
    return [
      {
        kind: 'item',
        key: 'delete',
        label: t('delete'),
        icon: Trash,
        isDanger: true,
        onSelect: () => operations.remove(targets, false),
      },
      ...(isTrashEnabled
        ? [
            {
              kind: 'item' as const,
              key: 'deletePermanently',
              label: t('deletePermanently'),
              icon: Trash2,
              isDanger: true,
              onSelect: () => operations.remove(targets, true),
            },
          ]
        : []),
    ]
  }

  function getCreateEntries(): MenuEntry[] {
    return [
      {
        kind: 'item',
        key: 'newFolder',
        label: t('newFolder'),
        icon: FolderPlus,
        onSelect: () => operations.startCreate(folder, 'directory'),
      },
      {
        kind: 'item',
        key: 'newFile',
        label: t('newFile'),
        icon: FilePlus,
        onSelect: () => operations.startCreate(folder, 'file'),
      },
      { kind: 'separator', key: 'separator-upload' },
      {
        kind: 'item',
        key: 'uploadFiles',
        label: t('uploadFiles'),
        icon: FileUp,
        onSelect: () => fileInput?.click(),
      },
      {
        kind: 'item',
        key: 'uploadFolder',
        label: t('uploadFolder'),
        icon: FolderUp,
        onSelect: () => folderInput?.click(),
      },
    ]
  }

  function handleMenuTarget(event: SyntheticEvent): void {
    const element = event.target instanceof Element ? event.target.closest('[data-row-id]') : null
    const id = element instanceof HTMLElement ? (element.dataset.rowId ?? null) : null
    if (id !== menuTargetId) {
      setMenuTargetId(id)
    }
  }

  function getMenuEntries(): MenuEntry[] {
    const row = menuTargetId === null ? undefined : table.getRowModel().rowsById[menuTargetId]
    if (row === undefined) {
      const canCreate = canWrite && query === ''
      return [
        ...(canCreate ? getCreateEntries() : []),
        ...(canCreate && clipboard !== null
          ? [
              {
                kind: 'item' as const,
                key: 'paste',
                label: t('paste'),
                icon: ClipboardPaste,
                onSelect: paste,
              },
            ]
          : []),
        ...(canCreate ? [{ kind: 'separator' as const, key: 'separator-create' }] : []),
        {
          kind: 'item',
          key: 'selectAll',
          label: t('selectAll'),
          icon: CheckCheck,
          disabled: rows.length === 0 || table.getIsAllRowsSelected(),
          onSelect: () => table.toggleAllRowsSelected(true),
        },
        { kind: 'item', key: 'refresh', label: t('refresh'), icon: RefreshCw, onSelect: reload },
      ]
    }
    const item = row.original
    const isSelected = row.getIsSelected()
    const downloadEntries = getDownloadEntries(getTargets(row))
    return [
      {
        kind: 'item',
        key: 'open',
        label: t('open'),
        icon: FolderOpen,
        onSelect: () => handleOpen(item),
      },
      ...(query === ''
        ? []
        : [
            {
              kind: 'item' as const,
              key: 'openLocation',
              label: t('openLocation'),
              icon: FolderSearch,
              onSelect: () => navigate(getBrowsePath(rootName, splitPath(item.path).slice(0, -1))),
            },
          ]),
      ...(downloadEntries.length === 0
        ? []
        : [{ kind: 'separator' as const, key: 'separator-download' }, ...downloadEntries]),
      { kind: 'separator', key: 'separator-select' },
      {
        kind: 'item',
        key: 'select',
        label: isSelected ? t('deselect') : t('select'),
        icon: isSelected ? SquareX : SquareCheck,
        onSelect: () => row.toggleSelected(!isSelected),
      },
      ...(canWrite
        ? [
            { kind: 'separator' as const, key: 'separator-write' },
            ...getWriteEntries(getTargets(row)),
            { kind: 'separator' as const, key: 'separator-delete' },
            ...getDeleteEntries(getTargets(row)),
          ]
        : []),
    ]
  }

  function renderOverlay(): ReactElement | null {
    if (selectedCount > 0) {
      const targets = selectedRows.map(toTarget)
      const downloadEntries = getDownloadEntries(targets)
      const archiveEntry = downloadEntries.find((entry) => entry.key === 'downloadArchive')
      const moreEntries = [
        ...downloadEntries.filter((entry) => entry !== archiveEntry),
        ...(canWrite
          ? [
              ...getWriteEntries(targets),
              ...getDeleteEntries(targets).filter((entry) => entry.key !== 'delete'),
            ]
          : []),
      ]
      return (
        <SelectionBar
          selectedCount={selectedCount}
          onDownload={archiveEntry?.kind === 'item' ? archiveEntry.onSelect : undefined}
          onDelete={canWrite ? () => operations.remove(targets, false) : undefined}
          moreEntries={moreEntries.length === 0 ? undefined : moreEntries}
          onClearSelection={clearSelection}
        />
      )
    }
    if (clipboard !== null && canWrite) {
      return (
        <ClipboardBar
          clipboard={clipboard}
          onPaste={query === '' ? paste : undefined}
          onClear={() => setClipboard(null)}
        />
      )
    }
    return null
  }

  function renderContent(): ReactElement {
    if (current === null) {
      return <StatusPanel status="loading" />
    }
    if (current.status === 'error') {
      return (
        <StatusPanel
          status="error"
          title={query === '' ? t('folderLoadFailed') : t('searchFailed')}
          detail={getErrorMessage(t, current.error)}
          onRetry={reload}
        />
      )
    }
    const viewProps = {
      table,
      onOpen: handleOpen,
      onDownload: (item: FileItem) => downloads.downloadFile({ root: rootName, path: item.path }),
      onOpenParent:
        query !== '' || segments.length === 0
          ? undefined
          : () => navigate(getBrowsePath(rootName, segments.slice(0, -1))),
      isLocationShown: query !== '',
      emptyMessage: query === '' ? t('folderEmpty') : t('searchNoResults', query),
    }
    // 列表上方的搜索提示和列表放在同一个元素里，提示变高时列表的虚拟滚动能重新定位各行。
    return (
      <div>
        {query === '' || rows.length === 0 ? null : (
          <div className={styles.searchSummary} role="status">
            <p>{t('searchResultCount', query, rows.length)}</p>
            {current.listing.isTruncated ? (
              <p className={styles.truncated}>{t('searchTruncated')}</p>
            ) : null}
          </div>
        )}
        <ContextMenu entries={getMenuEntries()}>
          <div
            onPointerDownCapture={handleMenuTarget}
            onTouchStartCapture={handleMenuTarget}
            onContextMenuCapture={handleMenuTarget}
          >
            {viewMode === 'list' ? (
              <FileList {...viewProps} sort={sort} onSortChange={setSort} />
            ) : (
              <FileGrid {...viewProps} />
            )}
          </div>
        </ContextMenu>
      </div>
    )
  }

  const SortArrow = sort.direction === 'ascending' ? ArrowUp : ArrowDown
  const header = (
    <>
      <div className={styles.breadcrumbs}>
        <Breadcrumbs
          rootName={rootName}
          segments={segments}
          onNavigate={(depth) => navigate(getBrowsePath(rootName, segments.slice(0, depth)))}
        />
      </div>
      <div className={styles.toolbar}>
        {canUpload ? (
          <DropdownMenu
            align="end"
            trigger={<IconButton icon={<Plus size={18} />} label={t('newOrUpload')} />}
            entries={getCreateEntries()}
          />
        ) : null}
        {canSearch ? (
          <SearchForm
            key={requestKey}
            activeQuery={query}
            onSearch={(nextQuery) => navigate(getBrowsePath(rootName, segments, nextQuery))}
          />
        ) : null}
        <DropdownMenu
          align="end"
          trigger={
            <IconButton
              // 列表视图在宽屏上点列标题排序，这个按钮只在网格视图和窄屏显示。
              className={viewMode === 'list' ? styles.narrowOnly : undefined}
              icon={<ArrowDownUp size={18} />}
              label={t('sortBy')}
            />
          }
          entries={SORT_KEYS.map((key) => ({
            kind: 'item',
            key,
            label: t(SORT_LABELS[key]),
            ...(sort.key === key ? { icon: SortArrow } : {}),
            onSelect: () => setSort(getNextSort(sort, key)),
          }))}
        />
        <SegmentedControl
          label={t('viewMode')}
          value={viewMode}
          options={[
            { value: 'list', label: t('viewList'), icon: <List size={16} />, isIconOnly: true },
            {
              value: 'grid',
              label: t('viewGrid'),
              icon: <LayoutGrid size={16} />,
              isIconOnly: true,
            },
          ]}
          onValueChange={setViewMode}
        />
      </div>
    </>
  )

  return (
    <MainLayout page="files" currentRoot={rootName} header={header} overlay={renderOverlay()}>
      <div
        className={styles.dropZone}
        data-drop-target={isDropTarget ? '' : undefined}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {renderContent()}
        {isDropTarget ? (
          <div className={styles.dropHint}>
            <p>{t('dropToUpload')}</p>
          </div>
        ) : null}
      </div>
      {canUpload ? (
        <>
          <input
            ref={setFileInput}
            type="file"
            multiple
            hidden
            aria-hidden
            tabIndex={-1}
            onChange={handleInputChange}
          />
          <input
            ref={setFolderInput}
            // React 的类型里没有 webkitdirectory，从展开的对象传入；有这个属性时选择框选的是文件夹。
            {...{ webkitdirectory: '' }}
            type="file"
            hidden
            aria-hidden
            tabIndex={-1}
            onChange={handleInputChange}
          />
        </>
      ) : null}
      {operations.dialogs}
      {downloads.dialogs}
      {previewFile === null ? null : (
        <FilePreview
          key={`${previewFile.root}/${previewFile.path}`}
          file={previewFile}
          name={previewFile.name}
          canEdit={canWrite}
          onDownload={() => downloads.downloadFile(previewFile)}
          onSaved={reload}
          onClose={() => setPreviewFile(null)}
        />
      )}
    </MainLayout>
  )
}
