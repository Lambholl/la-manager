import { Toast } from '@base-ui/react/toast'
import { Download, Ellipsis, Search, Trash, Upload } from 'lucide-react'
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { Checkbox } from '../components/Checkbox.tsx'
import { ContextMenu } from '../components/ContextMenu.tsx'
import { DropdownMenu } from '../components/DropdownMenu.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { ProgressBar } from '../components/ProgressBar.tsx'
import { SegmentedControl } from '../components/SegmentedControl.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { TextField } from '../components/TextField.tsx'
import { ConflictDialog } from '../files/ConflictDialog.tsx'
import { useTranslate } from '../i18n/translate-context.ts'
import { Breadcrumbs } from '../layout/Breadcrumbs.tsx'
import { UploadPanel } from '../transfers/UploadPanel.tsx'
import type { UploadItem } from '../transfers/UploadPanel.tsx'
import { createEntryMenu } from './entry-menu.ts'
import styles from './Showcase.module.css'

const MIB = 1024 * 1024

const SAMPLE_UPLOADS: readonly UploadItem[] = [
  {
    id: '1',
    name: 'vacation 2026.mp4',
    status: 'uploading',
    sentBytes: 900 * MIB,
    totalBytes: 2560 * MIB,
  },
  { id: '2', name: 'photos/IMG_0001.jpg', status: 'done', sentBytes: 4 * MIB, totalBytes: 4 * MIB },
  { id: '3', name: 'photos/IMG_0002.jpg', status: 'failed', sentBytes: MIB, totalBytes: 5 * MIB },
  { id: '4', name: 'photos/写真_0003.heic', status: 'queued', sentBytes: 0, totalBytes: 3 * MIB },
  { id: '5', name: 'notes.txt', status: 'canceled', sentBytes: 0, totalBytes: 2048 },
]

const LONG_SEGMENTS = [
  'projects',
  'la-manager',
  'apps',
  'web',
  'src',
  'components',
  '一个很长的文件夹名称',
]

function Section({
  title,
  isWide = false,
  children,
}: {
  title: string
  isWide?: boolean
  children: ReactNode
}): ReactElement {
  return (
    <section className={[styles.section, isWide ? styles.wide : ''].filter(Boolean).join(' ')}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  )
}

/** 逐个列出基础组件和业务组件在各种状态下的样子。分区标题用组件名。 */
export function ComponentGallery(): ReactElement {
  const t = useTranslate()
  const toastManager = Toast.useToastManager()
  const [isChecked, setIsChecked] = useState(true)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [isConflictOpen, setIsConflictOpen] = useState(false)
  const [uploads, setUploads] = useState<readonly UploadItem[]>(SAMPLE_UPLOADS)
  const [isUploadPanelCollapsed, setIsUploadPanelCollapsed] = useState(false)
  const entryMenu = createEntryMenu(t, (label) => toastManager.add({ title: label }))

  function cancelUploads(ids: ReadonlySet<string>): void {
    setUploads(
      uploads.map((item) =>
        ids.has(item.id) && (item.status === 'queued' || item.status === 'uploading')
          ? { ...item, status: 'canceled' }
          : item,
      ),
    )
  }

  return (
    <div className={styles.scroll}>
      <div className={styles.gallery}>
        <Section title="Button">
          <div className={styles.row}>
            <Button>{t('download')}</Button>
            <Button variant="primary" icon={<Upload size={16} aria-hidden />}>
              {t('upload')}
            </Button>
            <Button variant="danger" icon={<Trash size={16} aria-hidden />}>
              {t('delete')}
            </Button>
            <Button disabled>{t('rename')}</Button>
          </div>
          <div className={styles.row}>
            <Button size="small">{t('cancel')}</Button>
            <Button size="small" variant="primary">
              {t('conflictOverwrite')}
            </Button>
            <IconButton icon={<Download size={18} />} label={t('download')} />
            <IconButton size="small" icon={<Ellipsis size={16} />} label={t('moreActions')} />
            <IconButton disabled icon={<Trash size={18} />} label={t('delete')} />
          </div>
        </Section>

        <Section title="TextField / Checkbox / SegmentedControl">
          <TextField label={t('rename')} defaultValue="会议记录 2026-11.txt" />
          <TextField
            label={t('searchFileName')}
            isLabelHidden
            placeholder={t('searchFileName')}
            icon={<Search size={16} aria-hidden />}
          />
          <div className={styles.row}>
            <Checkbox label="checked" checked={isChecked} onCheckedChange={setIsChecked} />
            <Checkbox
              label="indeterminate"
              checked={false}
              indeterminate
              onCheckedChange={() => {}}
            />
            <Checkbox label="unchecked" checked={false} onCheckedChange={() => {}} />
            <Checkbox label="disabled" checked disabled onCheckedChange={() => {}} />
            <SegmentedControl
              label={t('viewMode')}
              value={view}
              options={[
                { value: 'list', label: t('viewList') },
                { value: 'grid', label: t('viewGrid') },
              ]}
              onValueChange={setView}
            />
          </div>
        </Section>

        <Section title="DropdownMenu / ContextMenu">
          <div className={styles.row}>
            <DropdownMenu
              trigger={
                <Button icon={<Ellipsis size={16} aria-hidden />}>{t('moreActions')}</Button>
              }
              entries={entryMenu}
            />
          </div>
          <ContextMenu entries={entryMenu} className={styles.contextArea}>
            ContextMenu
          </ContextMenu>
        </Section>

        <Section title="Dialog / Toast">
          <div className={styles.row}>
            <Button onClick={() => setIsConflictOpen(true)}>ConflictDialog</Button>
            <Button onClick={() => toastManager.add({ title: t('linkCopied') })}>Toast</Button>
            <Button
              onClick={() =>
                toastManager.add({
                  type: 'error',
                  title: t('folderLoadFailed'),
                  description: t('errorPermissionDenied'),
                })
              }
            >
              Toast error
            </Button>
          </div>
          <ConflictDialog
            open={isConflictOpen}
            name="IMG_20261102_143015.jpg"
            remainingCount={3}
            onResolve={(resolution, isAppliedToRemaining) => {
              setIsConflictOpen(false)
              toastManager.add({ title: `${resolution} / ${String(isAppliedToRemaining)}` })
            }}
          />
        </Section>

        <Section title="ProgressBar">
          <ProgressBar value={0} label="0" />
          <ProgressBar value={35} label="35" />
          <ProgressBar value={100} label="100" />
          <ProgressBar value={null} label="indeterminate" />
        </Section>

        <Section title="UploadPanel">
          <UploadPanel
            items={uploads}
            isCollapsed={isUploadPanelCollapsed}
            onCollapsedChange={setIsUploadPanelCollapsed}
            onCancel={(id) => cancelUploads(new Set([id]))}
            onCancelAll={() => cancelUploads(new Set(uploads.map((item) => item.id)))}
            onClose={() => setUploads(SAMPLE_UPLOADS)}
          />
        </Section>

        <Section title="Breadcrumbs">
          <Breadcrumbs rootName="files" segments={[]} onNavigate={() => {}} />
          <Breadcrumbs rootName="files" segments={LONG_SEGMENTS} onNavigate={() => {}} />
        </Section>

        <Section title="StatusPanel" isWide>
          <div className={styles.statusGrid}>
            <StatusPanel status="loading" />
            <StatusPanel
              status="error"
              title={t('folderLoadFailed')}
              detail={t('errorNotFound')}
              onRetry={() => {}}
            />
          </div>
        </Section>
      </div>
    </div>
  )
}
