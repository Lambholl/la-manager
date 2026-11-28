/**
 * 文件的预览方式：image、video、audio 用浏览器自带的元素播放直链；pdf、markdown 渲染后显示；
 * text 读取文本内容并在编辑器里打开；binary 是已知的二进制格式，只提供下载。
 */
export type PreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'markdown' | 'text' | 'binary'

// 只列出浏览器能直接显示或播放的格式；HEIC、AVI 等浏览器普遍不支持的格式按二进制处理。
const EXTENSION_GROUPS: readonly (readonly [PreviewKind, readonly string[]])[] = [
  ['image', ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'bmp', 'ico']],
  ['video', ['mp4', 'm4v', 'webm', 'mkv', 'mov', 'ogv']],
  ['audio', ['mp3', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'wav']],
  ['pdf', ['pdf']],
  ['markdown', ['md', 'markdown']],
  [
    'binary',
    [
      ...['zip', 'tar', 'gz', 'tgz', 'xz', 'bz2', 'zst', '7z', 'rar', 'deb', 'rpm', 'iso', 'img'],
      ...['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp'],
      ...['exe', 'dll', 'so', 'bin', 'heic', 'avi', 'wmv', 'ttf', 'otf', 'woff', 'woff2'],
    ],
  ],
]

const KINDS_BY_EXTENSION: ReadonlyMap<string, PreviewKind> = new Map(
  EXTENSION_GROUPS.flatMap(([kind, extensions]) =>
    extensions.map((extension) => [extension, kind] as const),
  ),
)

/** 按文件扩展名（不区分大小写）给出预览方式；没有扩展名或扩展名不认识时为 text。 */
export function getPreviewKind(fileName: string): PreviewKind {
  const dotIndex = fileName.lastIndexOf('.')
  if (dotIndex <= 0) {
    return 'text'
  }
  return KINDS_BY_EXTENSION.get(fileName.slice(dotIndex + 1).toLowerCase()) ?? 'text'
}
