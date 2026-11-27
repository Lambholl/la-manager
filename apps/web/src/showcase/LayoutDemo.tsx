import { Toast } from '@base-ui/react/toast'
import type { Entry } from '@la-manager/shared'
import { Ellipsis, FilePlus, FolderPlus, LayoutGrid, List, Search, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { Button } from '../components/Button.tsx'
import { ContextMenu } from '../components/ContextMenu.tsx'
import { DropdownMenu } from '../components/DropdownMenu.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { TextField } from '../components/TextField.tsx'
import { FileGrid } from '../files/FileGrid.tsx'
import { FileList } from '../files/FileList.tsx'
import type { SortState } from '../files/FileList.tsx'
import { FolderStatus } from '../files/FolderStatus.tsx'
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

// 展示用的简单排序：文件夹在前，再按排序列比较，名称按 UTF-16 码元比较。
function sortEntries(entries: readonly Entry[], sort: SortState): Entry[] {
  const direction = sort.direction === 'ascending' ? 1 : -1
  return [...entries].sort((a, b) => {
    if ((a.kind === 'directory') !== (b.kind === 'directory')) {
      return a.kind === 'directory' ? -1 : 1
    }
    if (sort.key === 'size') {
      return (a.size - b.size) * direction
    }
    if (sort.key === 'modified') {
      return (a.modifiedAtMs - b.modifiedAtMs) * direction
    }
    return (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) * direction
  })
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
  const [selectedNames, setSelectedNames] = useState<ReadonlySet<string>>(new Set())

  const entries = useMemo(
    () =>
      sortEntries(
        SAMPLE_ENTRIES.filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase())),
        sort,
      ),
    [query, sort],
  )
  const entryMenu = createEntryMenu(t, (label) => toastManager.add({ title: label }))

  function handleOpen(entry: Entry): void {
    if (entry.kind === 'directory') {
      setSegments([...segments, entry.name])
      setSelectedNames(new Set())
    } else {
      toastManager.add({ title: t('open'), description: entry.name })
    }
  }

  function renderContent(): ReactElement {
    if (folderState === 'loading' || folderState === 'empty') {
      return <FolderStatus status={folderState} />
    }
    if (folderState === 'error') {
      return (
        <FolderStatus
          status="error"
          errorCode="PERMISSION_DENIED"
          onRetry={() => toastManager.add({ title: t('retry') })}
        />
      )
    }
    const viewProps = {
      entries,
      selectedNames,
      onSelectionChange: setSelectedNames,
      onOpen: handleOpen,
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
        selectedNames.size > 0 && folderState === 'entries' ? (
          <SelectionBar
            selectedCount={selectedNames.size}
            onDownload={() => toastManager.add({ title: t('downloadArchive') })}
            onDelete={() => toastManager.add({ title: t('delete') })}
            onClearSelection={() => setSelectedNames(new Set())}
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
          onSelectPage={(next) => {
            setPage(next)
            setIsNavigationOpen(false)
          }}
        />
      }
    >
      {renderContent()}
    </AppShell>
  )
}
