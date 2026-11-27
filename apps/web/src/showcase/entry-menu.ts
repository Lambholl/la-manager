import { Copy, Download, FolderInput, FolderOpen, Link2, Pencil, Trash } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MenuEntry } from '../components/menu-entry.ts'
import type { Translate } from '../i18n/translate.ts'

/**
 * 生成展示页里条目的操作菜单。
 *
 * @param onSelect 选中任意一项时以这一项的文案触发。
 */
export function createEntryMenu(t: Translate, onSelect: (label: string) => void): MenuEntry[] {
  const item = (key: string, label: string, icon: LucideIcon, isDanger = false): MenuEntry => ({
    kind: 'item',
    key,
    label,
    icon,
    isDanger,
    onSelect: () => onSelect(label),
  })
  return [
    item('open', t('open'), FolderOpen),
    item('download', t('download'), Download),
    item('copyLink', t('copyLink'), Link2),
    { kind: 'separator', key: 'separator-edit' },
    item('rename', t('rename'), Pencil),
    item('move', t('moveTo'), FolderInput),
    item('copy', t('copyTo'), Copy),
    { kind: 'separator', key: 'separator-delete' },
    item('delete', t('delete'), Trash, true),
  ]
}
