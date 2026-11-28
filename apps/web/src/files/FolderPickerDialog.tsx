import { Folder, FolderPlus, FolderUp, HardDrive } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { EntryLocation } from '../api/file-operations.ts'
import { getErrorMessage } from '../api/error-message.ts'
import { Button } from '../components/Button.tsx'
import { ChoiceMenu } from '../components/ChoiceMenu.tsx'
import { Dialog } from '../components/Dialog.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { Breadcrumbs } from '../layout/Breadcrumbs.tsx'
import { compareNames } from './compare-names.ts'
import styles from './FolderPickerDialog.module.css'
import { NameDialog } from './NameDialog.tsx'

/** FolderPickerDialog 的参数。 */
export interface FolderPickerDialogProps {
  open: boolean
  title: string
  /** 确认按钮的文字，如“移动到这里”。 */
  confirmLabel: string
  /** 可以选择的根目录名称，按显示顺序。 */
  roots: readonly string[]
  /** 打开时所在的文件夹。 */
  initialFolder: EntryLocation
  /** 不能进入、也不能选为目标的文件夹，如正在移动的文件夹本身。 */
  blockedFolders: readonly EntryLocation[]
  /**
   * 读取 folder 里子文件夹的名称，不需要排序。这个函数变化时对话框重新读取，调用方要保持同一个函数。
   *
   * @throws 读取失败时拒绝，对话框里显示原因和重试按钮。
   */
  loadFolderNames: (folder: EntryLocation, signal: AbortSignal) => Promise<string[]>
  /**
   * 在 folder 里新建名为 name 的文件夹。拒绝时在新建对话框里显示原因。
   */
  onCreateFolder: (folder: EntryLocation, name: string) => Promise<void>
  /** 点确认按钮时以当前所在的文件夹触发。 */
  onConfirm: (folder: EntryLocation) => void
  /** 点取消、按 Esc 或点遮罩时以 false 触发。 */
  onOpenChange: (open: boolean) => void
}

type LoadResult =
  | { key: string; status: 'ready'; names: string[] }
  | { key: string; status: 'error'; error: unknown }

function splitPath(path: string): string[] {
  return path === '' ? [] : path.split('/')
}

function isSameLocation(a: EntryLocation, b: EntryLocation): boolean {
  return a.root === b.root && a.path === b.path
}

/**
 * 显示选择目标文件夹的对话框：可以切换根目录、逐层进入子文件夹、回到上层，以及新建文件夹。
 * 每次打开前由调用方换 `key` 重新挂载，所在位置才会回到 initialFolder。
 */
export function FolderPickerDialog({
  open,
  title,
  confirmLabel,
  roots,
  initialFolder,
  blockedFolders,
  loadFolderNames,
  onCreateFolder,
  onConfirm,
  onOpenChange,
}: FolderPickerDialogProps): ReactElement {
  const t = useTranslate()
  const [folder, setFolder] = useState(initialFolder)
  const [reloadCount, setReloadCount] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  const [newFolderKey, setNewFolderKey] = useState<number | null>(null)
  const requestKey = `${reloadCount}:${folder.root}/${folder.path}`
  const segments = splitPath(folder.path)

  useEffect(() => {
    const controller = new AbortController()
    loadFolderNames(folder, controller.signal).then(
      (names) => setResult({ key: requestKey, status: 'ready', names: names.sort(compareNames) }),
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, status: 'error', error })
        }
      },
    )
    return () => controller.abort()
  }, [folder, loadFolderNames, requestKey])

  const current = result?.key === requestKey ? result : null

  function openFolder(path: string): void {
    setFolder({ root: folder.root, path })
  }

  function renderList(): ReactElement {
    if (current === null) {
      return <p className={styles.status}>{t('loading')}</p>
    }
    if (current.status === 'error') {
      return (
        <div className={styles.status} role="alert">
          <p>{getErrorMessage(t, current.error)}</p>
          <Button size="small" onClick={() => setReloadCount((count) => count + 1)}>
            {t('retry')}
          </Button>
        </div>
      )
    }
    return (
      <ul className={styles.list}>
        {segments.length === 0 ? null : (
          <li>
            <button
              type="button"
              className={styles.folder}
              aria-label={t('parentFolder')}
              onClick={() => openFolder(segments.slice(0, -1).join('/'))}
            >
              <FolderUp size={18} aria-hidden />
              <span className={styles.name}>..</span>
            </button>
          </li>
        )}
        {current.names.map((name) => {
          const path = [...segments, name].join('/')
          const isBlocked = blockedFolders.some((blocked) =>
            isSameLocation(blocked, { root: folder.root, path }),
          )
          return (
            <li key={name}>
              <button
                type="button"
                className={styles.folder}
                disabled={isBlocked}
                onClick={() => openFolder(path)}
              >
                <Folder size={18} aria-hidden />
                <span className={styles.name}>{name}</span>
              </button>
            </li>
          )
        })}
        {current.names.length === 0 ? <li className={styles.empty}>{t('noSubfolders')}</li> : null}
      </ul>
    )
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        actions={
          <>
            <Button onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
            <Button
              variant="primary"
              disabled={current?.status !== 'ready'}
              onClick={() => onConfirm(folder)}
            >
              {confirmLabel}
            </Button>
          </>
        }
      >
        <div className={styles.location}>
          {roots.length > 1 ? (
            <ChoiceMenu
              label={t('chooseRoot')}
              trigger={
                <IconButton size="small" icon={<HardDrive size={16} />} label={t('chooseRoot')} />
              }
              value={folder.root}
              options={roots.map((root) => ({ value: root, label: root }))}
              onValueChange={(root) => setFolder({ root, path: '' })}
            />
          ) : null}
          <div className={styles.breadcrumbs}>
            <Breadcrumbs
              rootName={folder.root}
              segments={segments}
              onNavigate={(depth) => openFolder(segments.slice(0, depth).join('/'))}
            />
          </div>
          <IconButton
            size="small"
            icon={<FolderPlus size={16} />}
            label={t('newFolder')}
            disabled={current?.status !== 'ready'}
            onClick={() => setNewFolderKey(Date.now())}
          />
        </div>
        {renderList()}
      </Dialog>
      {newFolderKey === null ? null : (
        <NameDialog
          key={newFolderKey}
          open
          title={t('newFolder')}
          confirmLabel={t('create')}
          onSubmit={async (name) => {
            await onCreateFolder(folder, name)
            setNewFolderKey(null)
            setReloadCount((count) => count + 1)
          }}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setNewFolderKey(null)
            }
          }}
        />
      )}
    </>
  )
}
