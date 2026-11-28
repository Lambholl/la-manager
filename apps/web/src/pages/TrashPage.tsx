import { Toast } from '@base-ui/react/toast'
import type { MoveCopyResponse, TrashItem } from '@la-manager/shared'
import { Info, Trash } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { useLocation } from 'wouter'
import { ApiError } from '../api/api-client.ts'
import { getErrorMessage } from '../api/error-message.ts'
import { emptyTrash, listTrash, purgeTrashItem, restoreTrashItem } from '../api/file-operations.ts'
import { Button } from '../components/Button.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { ConflictDialog } from '../files/ConflictDialog.tsx'
import type { ConflictResolution } from '../files/ConflictDialog.tsx'
import { TrashList } from '../files/TrashList.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { getBrowsePath } from '../routes.ts'
import { useSession } from '../session/session-context.ts'
import { MainLayout } from './MainLayout.tsx'
import styles from './TrashPage.module.css'

interface TrashGroup {
  root: string
  /** 按删除时间从新到旧。 */
  items: TrashItem[]
}

type TrashResult =
  | { key: number; status: 'ready'; groups: TrashGroup[] }
  | { key: number; status: 'error'; error: unknown }

type Prompt =
  | {
      kind: 'confirm'
      key: number
      title: string
      description: string
      confirmLabel: string
      resolve: (isConfirmed: boolean) => void
    }
  | {
      kind: 'conflict'
      key: number
      name: string
      resolve: (resolution: ConflictResolution) => void
    }

/** 按根目录分组列出回收站里的项，可以逐个还原、逐个彻底删除，或清空一个根目录的回收站。 */
export function TrashPage(): ReactElement {
  const t = useTranslate()
  const { session, roots, client } = useSession()
  const toastManager = Toast.useToastManager()
  const [, navigate] = useLocation()
  const [reloadCount, setReloadCount] = useState(0)
  const [result, setResult] = useState<TrashResult | null>(null)
  const [prompt, setPrompt] = useState<Prompt | null>(null)
  // 回收站页只对管理员开放，访客的会话没有这个字段。
  const isTrashEnabled = session.identity === 'admin' && session.isTrashEnabled

  useEffect(() => {
    const controller = new AbortController()
    Promise.all(
      roots.map(async ({ name }) => ({
        root: name,
        items: (await listTrash(client, name, controller.signal)).sort(
          (a, b) => b.deletedAtMs - a.deletedAtMs,
        ),
      })),
    ).then(
      (groups) => setResult({ key: reloadCount, status: 'ready', groups }),
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key: reloadCount, status: 'error', error })
        }
      },
    )
    return () => controller.abort()
  }, [client, roots, reloadCount])

  const current = result?.key === reloadCount ? result : null

  function reload(): void {
    setReloadCount((count) => count + 1)
  }

  function showError(error: unknown): void {
    toastManager.add({ title: getErrorMessage(t, error), type: 'error' })
  }

  function askConfirm(title: string, description: string, confirmLabel: string): Promise<boolean> {
    return new Promise((resolve) => {
      setPrompt({ kind: 'confirm', key: Date.now(), title, description, confirmLabel, resolve })
    })
  }

  function askConflict(name: string): Promise<ConflictResolution> {
    return new Promise((resolve) => {
      setPrompt({ kind: 'conflict', key: Date.now(), name, resolve })
    })
  }

  async function restore(root: string, item: TrashItem): Promise<void> {
    let restored: MoveCopyResponse
    try {
      restored = await restoreTrashItem(client, root, item.id, 'fail')
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'ALREADY_EXISTS')) {
        throw error
      }
      const resolution = await askConflict(item.name)
      if (resolution === 'skip') {
        return
      }
      restored = await restoreTrashItem(client, root, item.id, resolution)
    }
    reload()
    const segments = restored.path.split('/')
    toastManager.add({
      title: t('restoredTo', `/${restored.path}`),
      actionProps: {
        children: t('openLocation'),
        onClick: () => navigate(getBrowsePath(root, segments.slice(0, -1))),
      },
    })
  }

  async function purge(root: string, item: TrashItem): Promise<void> {
    if (
      await askConfirm(
        t('purgeTitle', item.name),
        t('confirmDeleteDescription'),
        t('deletePermanently'),
      )
    ) {
      await purgeTrashItem(client, root, item.id)
      reload()
    }
  }

  async function empty(group: TrashGroup): Promise<void> {
    if (
      await askConfirm(
        t('emptyTrashTitle', group.root),
        t('emptyTrashDescription', group.items.length),
        t('emptyTrash'),
      )
    ) {
      await emptyTrash(client, group.root)
      reload()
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
          title={t('trashLoadFailed')}
          detail={getErrorMessage(t, current.error)}
          onRetry={reload}
        />
      )
    }
    return (
      <>
        {current.groups.map((group) => (
          <section key={group.root} className={styles.group} aria-label={group.root}>
            <div className={styles.groupHeader}>
              <h2 className={styles.root}>{group.root}</h2>
              <span className={styles.count}>{group.items.length}</span>
              <Button
                size="small"
                variant="danger"
                icon={<Trash size={16} aria-hidden />}
                disabled={group.items.length === 0}
                onClick={() => {
                  empty(group).catch(showError)
                }}
              >
                {t('emptyTrash')}
              </Button>
            </div>
            {group.items.length === 0 ? (
              <p className={styles.empty}>{t('trashEmpty')}</p>
            ) : (
              <TrashList
                items={group.items}
                onRestore={(item) => {
                  restore(group.root, item).catch(showError)
                }}
                onPurge={(item) => {
                  purge(group.root, item).catch(showError)
                }}
              />
            )}
          </section>
        ))}
      </>
    )
  }

  return (
    <MainLayout page="trash" header={<h1 className={styles.title}>{t('trash')}</h1>}>
      <div className={styles.page}>
        {isTrashEnabled ? null : (
          <p className={styles.notice}>
            <Info size={18} aria-hidden />
            {t('trashDisabled')}
          </p>
        )}
        {renderContent()}
      </div>
      {prompt?.kind === 'confirm' ? (
        <ConfirmDialog
          key={prompt.key}
          open
          title={prompt.title}
          description={prompt.description}
          confirmLabel={prompt.confirmLabel}
          isDanger
          onResolve={(isConfirmed) => {
            setPrompt(null)
            prompt.resolve(isConfirmed)
          }}
        />
      ) : null}
      {prompt?.kind === 'conflict' ? (
        <ConflictDialog
          key={prompt.key}
          open
          name={prompt.name}
          remainingCount={0}
          description={t('restoreConflictDescription')}
          canSkip={false}
          onResolve={(resolution) => {
            setPrompt(null)
            prompt.resolve(resolution)
          }}
        />
      ) : null}
    </MainLayout>
  )
}
