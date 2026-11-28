import { Toast } from '@base-ui/react/toast'
import type { ConflictPolicy, Entry } from '@la-manager/shared'
import { useCallback, useState } from 'react'
import type { ReactElement } from 'react'
import { ApiError } from '../api/api-client.ts'
import type { ApiClient } from '../api/api-client.ts'
import { getErrorMessage } from '../api/error-message.ts'
import {
  createEntry,
  deleteEntry,
  listEntries,
  renameEntry,
  transferEntry,
} from '../api/file-operations.ts'
import type { EntryLocation, TransferKind } from '../api/file-operations.ts'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import type { ClipboardItem } from '../files/clipboard-context.ts'
import { ConflictDialog } from '../files/ConflictDialog.tsx'
import type { ConflictResolution } from '../files/ConflictDialog.tsx'
import { FolderPickerDialog } from '../files/FolderPickerDialog.tsx'
import { NameDialog } from '../files/NameDialog.tsx'
import { useTranslate } from '../i18n/translate-context.ts'

/** 文件操作的对象：条目的位置、名称和种类。 */
export interface OperationTarget extends ClipboardItem {
  kind: Entry['kind']
}

/** useFileOperations 的参数。 */
export interface FileOperationsOptions {
  client: ApiClient
  /** 回收站关闭时删除总是彻底删除，删除前确认。 */
  isTrashEnabled: boolean
  /** 移动和复制时可以选的根目录名称。 */
  roots: readonly string[]
  /** 任何操作改动了文件后触发，调用方据此重新读取列表。 */
  onChanged: () => void
  /** 点“移入回收站”提示里的“打开回收站”时触发。 */
  onOpenTrash: () => void
}

/** useFileOperations 的结果。 */
export interface FileOperations {
  /** 操作用到的对话框，放进页面里渲染。 */
  dialogs: ReactElement
  /** 打开新建对话框，在 folder 里新建空文件或文件夹。 */
  startCreate: (folder: EntryLocation, kind: 'file' | 'directory') => void
  /** 打开改名对话框。 */
  startRename: (target: OperationTarget) => void
  /** 打开选择目标文件夹的对话框，选定后移动或复制 targets；对话框从 fromFolder 开始。 */
  startTransfer: (
    kind: TransferKind,
    targets: readonly ClipboardItem[],
    fromFolder: EntryLocation,
  ) => void
  /**
   * 把 targets 移动或复制到 destination 文件夹，有同名条目时逐个询问；出错的条目在提示里列出。
   */
  transfer: (
    kind: TransferKind,
    targets: readonly ClipboardItem[],
    destination: EntryLocation,
  ) => void
  /**
   * 删除 targets。回收站开启且 isPermanent 为 false 时移入回收站，否则先确认再彻底删除；
   * 和回收站不在同一个文件系统的条目另外询问是否彻底删除。
   */
  remove: (targets: readonly ClipboardItem[], isPermanent: boolean) => void
}

type DialogState =
  | { kind: 'create'; key: number; folder: EntryLocation; entryKind: 'file' | 'directory' }
  | { kind: 'rename'; key: number; target: OperationTarget }
  | {
      kind: 'pick'
      key: number
      transfer: TransferKind
      targets: readonly ClipboardItem[]
      fromFolder: EntryLocation
    }

interface ConflictAnswer {
  resolution: ConflictResolution
  isAppliedToRemaining: boolean
}

interface ConflictPrompt {
  key: number
  name: string
  remainingCount: number
  resolve: (answer: ConflictAnswer) => void
}

interface ConfirmPrompt {
  key: number
  title: string
  description: string
  resolve: (isConfirmed: boolean) => void
}

interface Failure {
  name: string
  error: unknown
}

// 失败提示里最多列出的条目数，其余只计入总数。
const MAX_LISTED_FAILURES = 3

const RESOLUTION_POLICIES: Readonly<Record<Exclude<ConflictResolution, 'skip'>, ConflictPolicy>> = {
  overwrite: 'overwrite',
  rename: 'rename',
}

function getParentPath(path: string): string {
  const separatorIndex = path.lastIndexOf('/')
  return separatorIndex === -1 ? '' : path.slice(0, separatorIndex)
}

function isInFolder(target: EntryLocation, folder: EntryLocation): boolean {
  return target.root === folder.root && getParentPath(target.path) === folder.path
}

/** 提供新建、改名、移动、复制和删除，以及它们需要的对话框、同名询问和结果提示。 */
export function useFileOperations({
  client,
  isTrashEnabled,
  roots,
  onChanged,
  onOpenTrash,
}: FileOperationsOptions): FileOperations {
  const t = useTranslate()
  const toastManager = Toast.useToastManager()
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [conflictPrompt, setConflictPrompt] = useState<ConflictPrompt | null>(null)
  const [confirmPrompt, setConfirmPrompt] = useState<ConfirmPrompt | null>(null)

  // FolderPickerDialog 在这个函数变化时重新读取，要保持同一个函数。
  const loadFolderNames = useCallback(
    async (folder: EntryLocation, signal: AbortSignal) =>
      (await listEntries(client, folder, signal))
        .filter((entry) => entry.kind === 'directory')
        .map((entry) => entry.name),
    [client],
  )

  function askConflict(name: string, remainingCount: number): Promise<ConflictAnswer> {
    return new Promise((resolve) => {
      setConflictPrompt({ key: Date.now(), name, remainingCount, resolve })
    })
  }

  function askConfirm(title: string, description: string): Promise<boolean> {
    return new Promise((resolve) => {
      setConfirmPrompt({ key: Date.now(), title, description, resolve })
    })
  }

  function showError(error: unknown): void {
    toastManager.add({ title: getErrorMessage(t, error), type: 'error' })
  }

  function showFailures(failures: readonly Failure[]): void {
    if (failures.length === 0) {
      return
    }
    const lines = failures
      .slice(0, MAX_LISTED_FAILURES)
      .map(({ name, error }) => t('operationFailure', name, getErrorMessage(t, error)))
    toastManager.add({
      title: t('operationFailedCount', failures.length),
      description: lines.join('\n'),
      type: 'error',
    })
  }

  async function runTransfer(
    kind: TransferKind,
    targets: readonly ClipboardItem[],
    destination: EntryLocation,
  ): Promise<void> {
    let existingNames: Set<string>
    try {
      existingNames = new Set((await listEntries(client, destination)).map((entry) => entry.name))
    } catch (error) {
      showError(error)
      return
    }
    // 移动到原来的文件夹什么也不用做；复制到原来的文件夹直接改用空闲的名称，和桌面文件管理器一致。
    const pending = targets.filter((target) => kind === 'copy' || !isInFolder(target, destination))
    const conflicting = pending.filter(
      (target) => existingNames.has(target.name) && !isInFolder(target, destination),
    )
    const plans: { target: ClipboardItem; policy: ConflictPolicy }[] = []
    let appliedAnswer: ConflictAnswer | null = null
    for (const target of pending) {
      if (isInFolder(target, destination)) {
        plans.push({ target, policy: 'rename' })
        continue
      }
      if (!existingNames.has(target.name)) {
        plans.push({ target, policy: 'fail' })
        continue
      }
      const remainingCount = conflicting.length - conflicting.indexOf(target) - 1
      const answer: ConflictAnswer =
        appliedAnswer ?? (await askConflict(target.name, remainingCount))
      if (answer.isAppliedToRemaining) {
        appliedAnswer = answer
      }
      if (answer.resolution !== 'skip') {
        plans.push({ target, policy: RESOLUTION_POLICIES[answer.resolution] })
      }
    }
    if (plans.length === 0) {
      return
    }
    const failures: Failure[] = []
    // 逐个发送：同一文件夹里的改名和覆盖要按顺序生效，空闲名称才不会撞上。
    for (const { target, policy } of plans) {
      try {
        await transferEntry(client, kind, target, destination, policy)
      } catch (error) {
        failures.push({ name: target.name, error })
      }
    }
    onChanged()
    const doneCount = plans.length - failures.length
    if (doneCount > 0) {
      toastManager.add({
        title: kind === 'move' ? t('movedCount', doneCount) : t('copiedCount', doneCount),
      })
    }
    showFailures(failures)
  }

  async function deleteTargets(
    targets: readonly ClipboardItem[],
    isPermanent: boolean,
  ): Promise<void> {
    const failures: Failure[] = []
    const crossDevice: ClipboardItem[] = []
    let doneCount = 0
    for (const target of targets) {
      try {
        await deleteEntry(client, target, isPermanent)
        doneCount += 1
      } catch (error) {
        if (!isPermanent && error instanceof ApiError && error.code === 'CROSS_DEVICE') {
          crossDevice.push(target)
        } else {
          failures.push({ name: target.name, error })
        }
      }
    }
    if (doneCount > 0) {
      onChanged()
      toastManager.add(
        isPermanent
          ? { title: t('deletedCount', doneCount) }
          : {
              title: t('trashedCount', doneCount),
              actionProps: { children: t('openTrash'), onClick: onOpenTrash },
            },
      )
    }
    showFailures(failures)
    if (
      crossDevice.length > 0 &&
      (await askConfirm(t('crossDeviceTitle', crossDevice.length), t('crossDeviceDescription')))
    ) {
      await deleteTargets(crossDevice, true)
    }
  }

  function transfer(
    kind: TransferKind,
    targets: readonly ClipboardItem[],
    destination: EntryLocation,
  ): void {
    runTransfer(kind, targets, destination).catch(showError)
  }

  function remove(targets: readonly ClipboardItem[], isPermanent: boolean): void {
    const isDeletedPermanently = isPermanent || !isTrashEnabled
    const confirmation = isDeletedPermanently
      ? askConfirm(t('confirmDeleteTitle', targets.length), t('confirmDeleteDescription'))
      : Promise.resolve(true)
    confirmation
      .then((isConfirmed) =>
        isConfirmed ? deleteTargets(targets, isDeletedPermanently) : undefined,
      )
      .catch(showError)
  }

  function closeDialog(isOpen: boolean): void {
    if (!isOpen) {
      setDialog(null)
    }
  }

  function renderDialog(): ReactElement | null {
    if (dialog === null) {
      return null
    }
    switch (dialog.kind) {
      case 'create':
        return (
          <NameDialog
            key={dialog.key}
            open
            title={dialog.entryKind === 'directory' ? t('newFolder') : t('newFile')}
            confirmLabel={t('create')}
            onSubmit={async (name) => {
              await createEntry(client, dialog.folder, name, dialog.entryKind)
              setDialog(null)
              onChanged()
            }}
            onOpenChange={closeDialog}
          />
        )
      case 'rename':
        return (
          <NameDialog
            key={dialog.key}
            open
            title={t('renameTitle', dialog.target.name)}
            initialName={dialog.target.name}
            isExtensionKept={dialog.target.kind !== 'directory'}
            confirmLabel={t('rename')}
            onSubmit={async (name) => {
              if (name !== dialog.target.name) {
                await renameEntry(client, dialog.target, name)
                onChanged()
              }
              setDialog(null)
            }}
            onOpenChange={closeDialog}
          />
        )
      case 'pick': {
        const { transfer: kind, targets } = dialog
        return (
          <FolderPickerDialog
            key={dialog.key}
            open
            title={
              kind === 'move' ? t('moveTitle', targets.length) : t('copyTitle', targets.length)
            }
            confirmLabel={kind === 'move' ? t('moveHere') : t('copyHere')}
            roots={roots}
            initialFolder={dialog.fromFolder}
            blockedFolders={targets}
            loadFolderNames={loadFolderNames}
            onCreateFolder={(folder, name) => createEntry(client, folder, name, 'directory')}
            onConfirm={(destination) => {
              setDialog(null)
              transfer(kind, targets, destination)
            }}
            onOpenChange={closeDialog}
          />
        )
      }
    }
  }

  const dialogs = (
    <>
      {renderDialog()}
      {conflictPrompt === null ? null : (
        <ConflictDialog
          key={conflictPrompt.key}
          open
          name={conflictPrompt.name}
          remainingCount={conflictPrompt.remainingCount}
          onResolve={(resolution, isAppliedToRemaining) => {
            setConflictPrompt(null)
            conflictPrompt.resolve({ resolution, isAppliedToRemaining })
          }}
        />
      )}
      {confirmPrompt === null ? null : (
        <ConfirmDialog
          key={confirmPrompt.key}
          open
          title={confirmPrompt.title}
          description={confirmPrompt.description}
          confirmLabel={t('deletePermanently')}
          isDanger
          onResolve={(isConfirmed) => {
            setConfirmPrompt(null)
            confirmPrompt.resolve(isConfirmed)
          }}
        />
      )}
    </>
  )

  return {
    dialogs,
    startCreate: (folder, entryKind) =>
      setDialog({ kind: 'create', key: Date.now(), folder, entryKind }),
    startRename: (target) => setDialog({ kind: 'rename', key: Date.now(), target }),
    startTransfer: (kind, targets, fromFolder) =>
      setDialog({ kind: 'pick', key: Date.now(), transfer: kind, targets, fromFolder }),
    transfer,
    remove,
  }
}
