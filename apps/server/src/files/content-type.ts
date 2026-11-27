const DEFAULT_CONTENT_TYPE = 'application/octet-stream'

// 只列出浏览器能直接预览或下载器常见的类型；其余按二进制文件下载。
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  txt: 'text/plain',
  log: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  json: 'application/json',
  html: 'text/html',
  htm: 'text/html',
  xhtml: 'application/xhtml+xml',
  xml: 'application/xml',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  zip: 'application/zip',
  gz: 'application/gzip',
  tar: 'application/x-tar',
}

// 浏览器会把这些类型当作文档执行其中的脚本。
const ACTIVE_CONTENT_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'application/xml',
  'image/svg+xml',
])

/** 按文件扩展名（不区分大小写）给出 Content-Type；不认识的扩展名为 `application/octet-stream`。 */
export function getContentType(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  const extension = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : ''
  return CONTENT_TYPES[extension] ?? DEFAULT_CONTENT_TYPE
}

/** 这种类型的文件是否只能以附件形式返回：HTML、XHTML、XML、SVG。 */
export function isAttachmentOnly(contentType: string): boolean {
  return ACTIVE_CONTENT_TYPES.has(contentType)
}
