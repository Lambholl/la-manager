import {
  ENTRIES_ROUTE,
  entriesResponseSchema,
  getDirectLinkPath,
  getRootRoutePath,
} from '@la-manager/shared'
import type { Entry } from '@la-manager/shared'
import { LayoutGrid, List } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { useLocation } from 'wouter'
import { getErrorMessage } from '../api/error-message.ts'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { FileGrid } from '../files/FileGrid.tsx'
import { FileList } from '../files/FileList.tsx'
import type { SortState } from '../files/FileList.tsx'
import { sortEntries } from '../files/sort-entries.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { Breadcrumbs } from '../layout/Breadcrumbs.tsx'
import { getBrowsePath } from '../routes.ts'
import type { BrowseTarget } from '../routes.ts'
import { useSession } from '../session/session-context.ts'
import styles from './BrowsePage.module.css'
import { MainLayout } from './MainLayout.tsx'

/** BrowsePage 的参数。 */
export interface BrowsePageProps {
  target: BrowseTarget
}

type FolderResult =
  | { key: string; status: 'entries'; entries: readonly Entry[] }
  | { key: string; status: 'error'; error: unknown }

const NO_SELECTION: ReadonlySet<string> = new Set()

/** 显示一个文件夹里的条目，地址里的根目录名和路径决定显示哪个文件夹。 */
export function BrowsePage({ target }: BrowsePageProps): ReactElement {
  const t = useTranslate()
  const { client } = useSession()
  const [, navigate] = useLocation()
  const { rootName, segments } = target
  const path = segments.join('/')
  // 换了文件夹，或者重试时，旧的结果和选中状态都不再适用；按 key 区分，不在 effect 里清空。
  const [reloadCount, setReloadCount] = useState(0)
  const requestKey = `${reloadCount}:${rootName}/${path}`
  const [result, setResult] = useState<FolderResult | null>(null)
  const [selection, setSelection] = useState({ key: '', names: NO_SELECTION })
  const [sort, setSort] = useState<SortState>({ key: 'name', direction: 'ascending' })
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')

  useEffect(() => {
    const controller = new AbortController()
    client
      .requestJson('GET', getRootRoutePath(ENTRIES_ROUTE, rootName), entriesResponseSchema, {
        query: { path },
        signal: controller.signal,
      })
      .then(
        (response) => setResult({ key: requestKey, status: 'entries', entries: response.entries }),
        (error: unknown) => {
          if (!controller.signal.aborted) {
            setResult({ key: requestKey, status: 'error', error })
          }
        },
      )
    return () => controller.abort()
  }, [client, rootName, path, requestKey])

  const current = result?.key === requestKey ? result : null
  const entries = useMemo(
    () => (current?.status === 'entries' ? sortEntries(current.entries, sort) : []),
    [current, sort],
  )
  const selectedNames = selection.key === requestKey ? selection.names : NO_SELECTION

  function handleOpen(entry: Entry): void {
    if (entry.kind === 'directory') {
      navigate(getBrowsePath(rootName, [...segments, entry.name]))
    } else if (entry.kind === 'file') {
      window.open(
        getDirectLinkPath(rootName, [...segments, entry.name].join('/')),
        '_blank',
        'noopener',
      )
    }
  }

  function renderContent(): ReactElement {
    if (current === null) {
      return <StatusPanel status="loading" />
    }
    if (current.status === 'error') {
      return (
        <StatusPanel
          status="error"
          title={t('folderLoadFailed')}
          detail={getErrorMessage(t, current.error)}
          onRetry={() => setReloadCount((count) => count + 1)}
        />
      )
    }
    const viewProps = {
      entries,
      selectedNames,
      onSelectionChange: (names: ReadonlySet<string>) => setSelection({ key: requestKey, names }),
      onOpen: handleOpen,
      onOpenParent:
        segments.length === 0
          ? undefined
          : () => navigate(getBrowsePath(rootName, segments.slice(0, -1))),
    }
    return viewMode === 'list' ? (
      <FileList {...viewProps} sort={sort} onSortChange={setSort} />
    ) : (
      <FileGrid {...viewProps} />
    )
  }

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
    <MainLayout page="files" currentRoot={rootName} header={header}>
      {renderContent()}
    </MainLayout>
  )
}
