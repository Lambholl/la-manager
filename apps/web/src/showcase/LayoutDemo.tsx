import { Toast } from '@base-ui/react/toast'
import type { RowSelectionState } from '@tanstack/react-table'
import { Ellipsis, FilePlus, FolderPlus, LayoutGrid, List, Search, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { ContextMenu } from '../components/ContextMenu.tsx'
import { DropdownMenu } from '../components/DropdownMenu.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { TextField } from '../components/TextField.tsx'
import { useFileTable } from '../files/file-table.ts'
import type { FileItem, SortState } from '../files/file-table.ts'
import { FileGrid } from '../files/FileGrid.tsx'
import { FileList } from '../files/FileList.tsx'
import { SelectionBar } from '../files/SelectionBar.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { AppShell } from '../layout/AppShell.tsx'
import { Breadcrumbs } from '../layout/Breadcrumbs.tsx'
import { Sidebar } from '../layout/Sidebar.tsx'
import type { SidebarPage } from '../layout/Sidebar.tsx'
import { createEntryMenu } from './entry-menu.ts'
import { SAMPLE_ENTRIES, SAMPLE_ROOTS, SAMPLE_SEGMENTS } from './sample-entries.ts'
import styles from './Showcase.module.css'

/** 内容区显示的状态：条目列表，或者正在加载、空文件夹、加载失败。 */
export type FolderDemoState = 'entries' | 'loading' | 'empty' | 'error'

/** LayoutDemo 的参数。 */
export interface LayoutDemoProps {
  folderState: FolderDemoState
}

/** 用固定数据拼出应用的文件页面：侧栏、顶栏、选中条、列表或网格视图。 */
export function LayoutDemo({ folderState }: LayoutDemoProps): ReactElement {
  const t = useTranslate()
  const toastManager = Toast.useToastManager()
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const [page, setPage] = useState<SidebarPage>('files')
  const [currentRoot, setCurrentRoot] = useState(SAMPLE_ROOTS[0]?.name ?? '')
  const [segments, setSegments] = useState<readonly string[]>(SAMPLE_SEGMENTS)
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState>({ key: 'name', direction: 'ascending' })
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})

  const items = useMemo(
    (): FileItem[] =>
      folderState === 'empty'
        ? []
        : SAMPLE_ENTRIES.filter((entry) =>
            entry.name.toLowerCase().includes(query.toLowerCase()),
          ).map((entry) => ({ ...entry, path: entry.name })),
    [folderState, query],
  )
  const table = useFileTable({ items, sort, rowSelection, onRowSelectionChange: setRowSelection })
  const selectedCount = table.getSelectedRowModel().rows.length
  const entryMenu = createEntryMenu(t, (label) => toastManager.add({ title: label }))

  function handleOpen(item: FileItem): void {
    if (item.kind === 'directory') {
      setSegments([...segments, item.name])
      setRowSelection({})
    } else {
      toastManager.add({ title: t('open'), description: item.name })
    }
  }

  function renderContent(): ReactElement {
    if (folderState === 'loading') {
      return <StatusPanel status="loading" />
    }
    if (folderState === 'error') {
      return (
        <StatusPanel
          status="error"
          title={t('folderLoadFailed')}
          detail={t('errorPermissionDenied')}
          onRetry={() => toastManager.add({ title: t('retry') })}
        />
      )
    }
    const viewProps = {
      table,
      emptyMessage: t('folderEmpty'),
      onOpen: handleOpen,
      onDownload: () => toastManager.add({ title: t('download') }),
      onOpenParent:
        segments.length === 0
          ? undefined
          : () => {
              setSegments(segments.slice(0, -1))
              setRowSelection({})
            },
    }
    return (
      <ContextMenu entries={entryMenu}>
        {viewMode === 'list' ? (
          <FileList {...viewProps} sort={sort} onSortChange={setSort} />
        ) : (
          <FileGrid {...viewProps} />
        )}
      </ContextMenu>
    )
  }

  const header = (
    <>
      <div className={styles.breadcrumbs}>
        <Breadcrumbs
          rootName={currentRoot}
          segments={segments}
          onNavigate={(depth) => setSegments(segments.slice(0, depth))}
        />
      </div>
      <div className={styles.toolbar}>
        <TextField
          className={styles.search}
          label={t('searchFileName')}
          isLabelHidden
          placeholder={t('searchFileName')}
          icon={<Search size={16} aria-hidden />}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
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
        <Button variant="primary" icon={<Upload size={16} aria-hidden />}>
          {t('upload')}
        </Button>
        <DropdownMenu
          align="end"
          trigger={<IconButton icon={<Ellipsis size={18} />} label={t('moreActions')} />}
          entries={[
            {
              kind: 'item',
              key: 'newFolder',
              label: t('newFolder'),
              icon: FolderPlus,
              onSelect: () => toastManager.add({ title: t('newFolder') }),
            },
            {
              kind: 'item',
              key: 'newFile',
              label: t('newFile'),
              icon: FilePlus,
              onSelect: () => toastManager.add({ title: t('newFile') }),
            },
          ]}
        />
      </div>
    </>
  )

  return (
    <AppShell
      isNavigationOpen={isNavigationOpen}
      onNavigationOpenChange={setIsNavigationOpen}
      header={header}
      overlay={
        selectedCount > 0 && folderState === 'entries' ? (
          <SelectionBar
            selectedCount={selectedCount}
            onDownload={() => toastManager.add({ title: t('downloadArchive') })}
            onDelete={() => toastManager.add({ title: t('delete') })}
            onClearSelection={() => setRowSelection({})}
          />
        ) : null
      }
      sidebar={
        <Sidebar
          roots={SAMPLE_ROOTS}
          page={page}
          currentRoot={currentRoot}
          onSelectRoot={(rootName) => {
            setPage('files')
            setCurrentRoot(rootName)
            setSegments([])
            setIsNavigationOpen(false)
          }}
          onOpenTrash={() => {
            setPage('trash')
            setIsNavigationOpen(false)
          }}
        />
      }
    >
      {renderContent()}
    </AppShell>
  )
}
