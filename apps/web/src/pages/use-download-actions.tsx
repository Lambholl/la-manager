import { Toast } from '@base-ui/react/toast'
import { getDirectLinkPath, isOperationAllowed } from '@la-manager/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { getErrorMessage } from '../api/error-message.ts'
import type { EntryLocation } from '../api/file-operations.ts'
import { createDownloadLinks, getArchivePath, getFileDownloadPath } from '../api/transfers.ts'
import { copyText } from '../copy-text.ts'
import { useTranslate } from '../i18n/translate-context.ts'
import { useSession } from '../session/session-context.ts'
import { DownloadLinksDialog } from '../transfers/DownloadLinksDialog.tsx'

/** useDownloadActions 的结果。 */
export interface DownloadActions {
  /** 操作用到的对话框，放进页面里渲染。 */
  dialogs: ReactNode
  /** 以附件形式下载单个文件。 */
  downloadFile: (file: EntryLocation) => void
  /**
   * 把 folder 里的 names 打包成 zip 下载。
   *
   * @param names 不传时打包 folder 本身。
   */
  downloadArchive: (folder: EntryLocation, names?: readonly string[]) => void
  /**
   * 复制单个文件的链接：公开根目录为直链，私有根目录为有效期内不需要登录的下载链接。
   * 没能写进剪贴板时改为在对话框里显示链接。
   */
  copyLink: (file: EntryLocation, isRootPublic: boolean) => void
  /** 为一个根目录里的 paths 生成下载链接，在对话框里列出；文件夹展开为其中的文件。 */
  showDownloadLinks: (root: string, paths: readonly string[], isRootPublic: boolean) => void
}

interface LinksDialogState {
  key: number
  urls: readonly string[]
  isTruncated: boolean
  isPublic: boolean
}

function startDownload(path: string): void {
  const link = document.createElement('a')
  link.href = path
  link.download = ''
  document.body.append(link)
  link.click()
  link.remove()
}

/** 提供单个文件下载、打包下载、复制链接和批量下载链接，以及显示链接的对话框和结果提示。 */
export function useDownloadActions(): DownloadActions {
  const t = useTranslate()
  const { session, client } = useSession()
  const toastManager = Toast.useToastManager()
  const [linksDialog, setLinksDialog] = useState<LinksDialogState | null>(null)
  const canCreateLinks = isOperationAllowed(
    session.identity,
    'createDownloadLinks',
    session.permissionSettings,
  )

  function showError(error: unknown): void {
    toastManager.add({ title: getErrorMessage(t, error), type: 'error' })
  }

  async function copyUrls(text: string, count: number): Promise<boolean> {
    const isCopied = await copyText(text)
    toastManager.add(
      isCopied
        ? { title: count === 1 ? t('linkCopied') : t('linksCopied', count) }
        : { title: t('copyFailed'), type: 'error' },
    )
    return isCopied
  }

  async function copyLink(file: EntryLocation, isRootPublic: boolean): Promise<void> {
    // 访客不能生成下载链接，只会浏览公开根目录，直链就是当前地址下的 /f/ 路径。
    const url = canCreateLinks
      ? (await createDownloadLinks(client, file.root, [file.path])).urls[0]
      : new URL(getDirectLinkPath(file.root, file.path), window.location.origin).href
    if (url === undefined) {
      toastManager.add({ title: t('noDownloadableFiles') })
      return
    }
    if (await copyText(url)) {
      toastManager.add({ title: t('linkCopied') })
    } else {
      setLinksDialog({ key: Date.now(), urls: [url], isTruncated: false, isPublic: isRootPublic })
    }
  }

  async function showDownloadLinks(
    root: string,
    paths: readonly string[],
    isRootPublic: boolean,
  ): Promise<void> {
    const { urls, isTruncated } = await createDownloadLinks(client, root, paths)
    if (urls.length === 0) {
      toastManager.add({ title: t('noDownloadableFiles') })
      return
    }
    setLinksDialog({ key: Date.now(), urls, isTruncated, isPublic: isRootPublic })
  }

  return {
    dialogs:
      linksDialog === null ? null : (
        <DownloadLinksDialog
          key={linksDialog.key}
          open
          urls={linksDialog.urls}
          isTruncated={linksDialog.isTruncated}
          isPublic={linksDialog.isPublic}
          onCopy={(text) => copyUrls(text, linksDialog.urls.length)}
          onClose={() => setLinksDialog(null)}
        />
      ),
    downloadFile: (file) => startDownload(getFileDownloadPath(file)),
    downloadArchive: (folder, names) => startDownload(getArchivePath(folder, names)),
    copyLink: (file, isRootPublic) => {
      copyLink(file, isRootPublic).catch(showError)
    },
    showDownloadLinks: (root, paths, isRootPublic) => {
      showDownloadLinks(root, paths, isRootPublic).catch(showError)
    },
  }
}
