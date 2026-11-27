// 在开发用的根目录里生成演示文件：dev.local/files/demo/。每次运行先删掉整个 demo 文件夹再重新生成。
// 内容覆盖界面要检查的情况：各种文件类型、中日文和超长文件名、带 %、#、? 的名称、深层路径、空文件夹、上万个条目的文件夹、
// 符号链接（含目标不存在的）、FIFO、大文件，以及带脚本的 Markdown（检查预览不执行脚本）。
import { execFileSync } from 'node:child_process'
import { mkdir, rm, symlink, truncate, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { REPO_ROOT } from './repo-root.mjs'

const DEMO_DIRECTORY = join(REPO_ROOT, 'dev.local', 'files', 'demo')
const MANY_FILES_COUNT = 10_000
const LARGE_FILE_BYTES = 64 * 1024 * 1024
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * 生成 PNG：从左上到右下的渐变。
 *
 * @param {number} width
 * @param {number} height
 * @returns {Buffer}
 */
function createPng(width, height) {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.writeUInt8(8, 8) // 每通道 8 位
  header.writeUInt8(2, 9) // RGB
  const rows = []
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 3) // 每行开头一个字节的过滤类型，0 表示不过滤
    for (let x = 0; x < width; x += 1) {
      row.writeUInt8(Math.round(194 + (61 * x) / width), 1 + x * 3)
      row.writeUInt8(Math.round(65 + (150 * y) / height), 2 + x * 3)
      row.writeUInt8(Math.round(12 + (200 * (x + y)) / (width + height)), 3 + x * 3)
    }
    rows.push(row)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/**
 * 生成 16 位单声道 WAV：正弦波。
 *
 * @param {number} seconds
 * @returns {Buffer}
 */
function createWav(seconds) {
  const sampleRate = 8000
  const samples = sampleRate * seconds
  const data = Buffer.alloc(samples * 2)
  for (let index = 0; index < samples; index += 1) {
    data.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * 440 * index) / sampleRate) * 12000),
      index * 2,
    )
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVEfmt ', 8, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // 单声道
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

/**
 * 生成一页的 PDF，交叉引用表的偏移按实际写入的位置计算。
 *
 * @param {string} text 只用 ASCII。
 * @returns {Buffer}
 */
function createPdf(text) {
  const content = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let output = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = output.length
    output += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xrefOffset = output.length
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  output += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return Buffer.from(output, 'latin1')
}

const MARKDOWN = `# λ-manager 演示

这是一个 **Markdown** 文件，用来检查预览。

- 列表项一
- 列表项二

\`\`\`ts
const answer: number = 42
\`\`\`

下面两行在预览里不应执行：

<script>alert('script')</script>
<img src="missing.png" onerror="alert('onerror')">
`

/** @type {Record<string, string | Buffer>} 相对 demo 文件夹的路径和内容。 */
const FILES = {
  'README.md': MARKDOWN,
  '会议记录 2026-11.txt': '会议记录\n\n1. 确定前端样式\n2. 安排下一步工作\n'.repeat(40),
  '設計メモ.md': '# 設計メモ\n\n日本語のファイル名と本文の表示を確認します。\n',
  '🎵 playlist.txt': 'track-01.mp3\ntrack-02.mp3\n',
  'main.ts': 'export function greet(name: string): string {\n  return `Hello, ${name}`\n}\n',
  'config.toml': '[server]\nlisten = "127.0.0.1:8080"\n',
  'budget.csv': 'month,amount\n2026-09,1200\n2026-10,980\n2026-11,1430\n',
  'empty.txt': '',
  '.hidden-settings': 'visible=false\n',
  [`${'一个名字非常非常长的文件'.repeat(6)}.txt`]: '长文件名\n',
  'Photos/gradient.png': createPng(320, 200),
  'Photos/icon.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#c2410c"/></svg>\n',
  '写真と動画/サンプル.png': createPng(64, 64),
  'Music/tone-440Hz.wav': createWav(2),
  '文档/report.pdf': createPdf('lambda-manager demo PDF'),
  '文档/说明.md': '# 说明\n\n中文文件夹里的文件。\n',
  'projects/la-manager/设计稿/notes.md': '# 设计稿\n\n深层路径，用来检查面包屑。\n',
  '50% off #1?/说明.txt': '名称里有 %、#、?，检查页面地址的编码。\n',
}

await rm(DEMO_DIRECTORY, { recursive: true, force: true })
await mkdir(DEMO_DIRECTORY, { recursive: true })
for (const [path, content] of Object.entries(FILES)) {
  const target = join(DEMO_DIRECTORY, path)
  await mkdir(join(target, '..'), { recursive: true })
  await writeFile(target, content)
}
await mkdir(join(DEMO_DIRECTORY, '空文件夹'))

const manyDirectory = join(DEMO_DIRECTORY, `${MANY_FILES_COUNT} 个文件`)
await mkdir(manyDirectory)
for (let index = 0; index < MANY_FILES_COUNT; index += 1) {
  await writeFile(join(manyDirectory, `file-${String(index).padStart(5, '0')}.txt`), `${index}\n`)
}

// 稀疏文件，不实际占用磁盘空间，用来看上传和下载的进度。
const largeFile = join(DEMO_DIRECTORY, 'large-64MiB.bin')
await writeFile(largeFile, '')
await truncate(largeFile, LARGE_FILE_BYTES)

await symlink('README.md', join(DEMO_DIRECTORY, 'link-to-readme.md'))
await symlink('Photos', join(DEMO_DIRECTORY, 'link-to-photos'))
await symlink('missing-target', join(DEMO_DIRECTORY, 'broken-link'))
try {
  execFileSync('mkfifo', [join(DEMO_DIRECTORY, 'pipe')])
} catch (error) {
  console.warn(`Skipped FIFO: ${error instanceof Error ? error.message : String(error)}`)
}

// 修改时间分散到过去一年里，按修改时间排序时顺序明显。
const nowMs = Date.now()
const topLevelNames = [
  ...Object.keys(FILES).filter((path) => !path.includes('/')),
  'large-64MiB.bin',
]
for (const [index, name] of topLevelNames.entries()) {
  const time = new Date(nowMs - ((index * 37) % 365) * DAY_MS)
  await utimes(join(DEMO_DIRECTORY, name), time, time)
}

console.log(`Created demo files in ${DEMO_DIRECTORY}`)
