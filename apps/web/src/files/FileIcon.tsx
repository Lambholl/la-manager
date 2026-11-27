import type { Entry } from '@la-manager/shared'
import {
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileMusic,
  FileQuestionMark,
  FileSpreadsheet,
  FileText,
  FileVideoCamera,
  Folder,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { createElement } from 'react'
import type { ReactElement } from 'react'

const EXTENSION_GROUPS: readonly (readonly [LucideIcon, readonly string[]])[] = [
  [FileImage, ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'bmp', 'ico', 'heic']],
  [FileVideoCamera, ['mp4', 'm4v', 'mkv', 'webm', 'mov', 'avi']],
  [FileMusic, ['mp3', 'flac', 'wav', 'ogg', 'opus', 'm4a', 'aac']],
  [FileArchive, ['zip', 'tar', 'gz', 'tgz', 'xz', 'bz2', 'zst', '7z', 'rar', 'deb']],
  [FileSpreadsheet, ['csv', 'tsv', 'xlsx', 'xls', 'ods']],
  [FileText, ['txt', 'md', 'markdown', 'log', 'pdf', 'doc', 'docx', 'odt', 'rtf']],
  [
    FileCode,
    [
      ...['js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'json', 'html', 'css', 'xml', 'yaml', 'yml'],
      ...['toml', 'ini', 'conf', 'py', 'rs', 'go', 'c', 'h', 'cpp', 'java', 'sh', 'sql'],
    ],
  ],
]

const ICONS_BY_EXTENSION: ReadonlyMap<string, LucideIcon> = new Map(
  EXTENSION_GROUPS.flatMap(([icon, extensions]) =>
    extensions.map((extension) => [extension, icon] as const),
  ),
)

function getIcon(entry: Entry): LucideIcon {
  if (entry.kind === 'directory') {
    return Folder
  }
  if (entry.kind === 'other') {
    return FileQuestionMark
  }
  const dotIndex = entry.name.lastIndexOf('.')
  if (dotIndex <= 0) {
    return File
  }
  return ICONS_BY_EXTENSION.get(entry.name.slice(dotIndex + 1).toLowerCase()) ?? File
}

/** FileIcon 的参数。 */
export interface FileIconProps {
  entry: Entry
  /** 边长，单位 px。默认 20。 */
  size?: number
  className?: string | undefined
}

/** 按条目类型和扩展名显示图标。 */
export function FileIcon({ entry, size = 20, className }: FileIconProps): ReactElement {
  return createElement(getIcon(entry), { size, className, 'aria-hidden': true })
}
