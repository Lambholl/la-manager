// 把 la-manager.exe、前端构建产物、Windows 配置模板、空的根目录和许可证打成 release/ 下的 Windows 便携 zip。
// 运行前先生成 apps/server/out/la-manager.exe 和 apps/web/dist/，入口是 `pnpm build:windows`。
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { REPO_ROOT } from './repo-root.mjs'

const PACKAGE_NAME = 'la-manager'
const EXECUTABLE = join(REPO_ROOT, 'apps', 'server', 'out', 'la-manager.exe')
const WEB_DIRECTORY = join(REPO_ROOT, 'apps', 'web', 'dist')
const CONFIG_TEMPLATE = join(REPO_ROOT, 'packaging', 'windows', 'config.toml')
const RELEASE_DIRECTORY = join(REPO_ROOT, 'release')

const LOCAL_HEADER_SIGNATURE = 0x04034b50
const CENTRAL_HEADER_SIGNATURE = 0x02014b50
const END_SIGNATURE = 0x06054b50
// 主机类型 0（MS-DOS）：外部属性按 DOS 属性解读，资源管理器据此认出文件夹。
const VERSION = 20
const FLAG_UTF8 = 0x0800
const METHOD_STORE = 0
const METHOD_DEFLATE = 8
const DOS_DIRECTORY_ATTRIBUTE = 0x10
// 产物里每一项都远小于这些上限，不需要 ZIP64。
const ENTRY_COUNT_LIMIT = 0xffff
const SIZE_LIMIT = 0xffffffff

for (const path of [EXECUTABLE, join(WEB_DIRECTORY, 'index.html')]) {
  if (!existsSync(path)) {
    console.error(`缺少 ${path}，先运行 pnpm build 和 pnpm build:executable:win。`)
    process.exit(1)
  }
}

// 发布工作流传入 tag 里的版本；本地构建不传时用 0.0.0。
const version = process.env['LA_MANAGER_VERSION'] ?? '0.0.0'
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`LA_MANAGER_VERSION 要写成 X.Y.Z：${version}`)
  process.exit(1)
}
const topDirectory = `${PACKAGE_NAME}-${version}`
const outputPath = join(RELEASE_DIRECTORY, `${topDirectory}-windows-x64.zip`)

/** @type {{ path: string, data: Buffer | undefined }[]} 文件夹的 data 为 undefined。 */
const entries = []
const addDirectory = (path) => entries.push({ path, data: undefined })
const addFile = (path, source) => entries.push({ path, data: readFileSync(source) })
const addTree = (path, source) => {
  addDirectory(path)
  const children = readdirSync(source, { withFileTypes: true })
  children.sort((first, second) => (first.name < second.name ? -1 : 1))
  for (const child of children) {
    const childPath = `${path}/${child.name}`
    if (child.isDirectory()) {
      addTree(childPath, join(source, child.name))
    } else {
      addFile(childPath, join(source, child.name))
    }
  }
}

addDirectory(topDirectory)
addFile(`${topDirectory}/la-manager.exe`, EXECUTABLE)
addTree(`${topDirectory}/web`, WEB_DIRECTORY)
addFile(`${topDirectory}/config.toml`, CONFIG_TEMPLATE)
addDirectory(`${topDirectory}/files`)
addFile(`${topDirectory}/LICENSE.txt`, join(REPO_ROOT, 'LICENSE'))

// zip 里的时间是 DOS 格式的本地时间，精确到两秒。
const now = new Date()
const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()

const parts = []
const centralHeaders = []
let offset = 0
for (const { path, data } of entries) {
  const isDirectory = data === undefined
  const name = Buffer.from(isDirectory ? `${path}/` : path, 'utf8')
  const content = isDirectory ? Buffer.alloc(0) : deflateRawSync(data, { level: 9 })
  const crc = isDirectory ? 0 : crc32(data)
  const size = isDirectory ? 0 : data.length

  const header = Buffer.alloc(30)
  header.writeUInt32LE(LOCAL_HEADER_SIGNATURE, 0)
  header.writeUInt16LE(VERSION, 4)
  header.writeUInt16LE(FLAG_UTF8, 6)
  header.writeUInt16LE(isDirectory ? METHOD_STORE : METHOD_DEFLATE, 8)
  header.writeUInt16LE(dosTime, 10)
  header.writeUInt16LE(dosDate, 12)
  header.writeUInt32LE(crc, 14)
  header.writeUInt32LE(content.length, 18)
  header.writeUInt32LE(size, 22)
  header.writeUInt16LE(name.length, 26)

  const central = Buffer.alloc(46)
  central.writeUInt32LE(CENTRAL_HEADER_SIGNATURE, 0)
  central.writeUInt16LE(VERSION, 4)
  central.writeUInt16LE(VERSION, 6)
  central.writeUInt16LE(FLAG_UTF8, 8)
  central.writeUInt16LE(isDirectory ? METHOD_STORE : METHOD_DEFLATE, 10)
  central.writeUInt16LE(dosTime, 12)
  central.writeUInt16LE(dosDate, 14)
  central.writeUInt32LE(crc, 16)
  central.writeUInt32LE(content.length, 20)
  central.writeUInt32LE(size, 24)
  central.writeUInt16LE(name.length, 28)
  central.writeUInt32LE(isDirectory ? DOS_DIRECTORY_ATTRIBUTE : 0, 38)
  central.writeUInt32LE(offset, 42)
  centralHeaders.push(central, name)

  parts.push(header, name, content)
  offset += header.length + name.length + content.length
}

const centralDirectory = Buffer.concat(centralHeaders)
if (
  entries.length >= ENTRY_COUNT_LIMIT ||
  offset >= SIZE_LIMIT ||
  offset + centralDirectory.length >= SIZE_LIMIT
) {
  console.error('zip 超过普通格式的上限，需要 ZIP64。')
  process.exit(1)
}
const end = Buffer.alloc(22)
end.writeUInt32LE(END_SIGNATURE, 0)
end.writeUInt16LE(entries.length, 8)
end.writeUInt16LE(entries.length, 10)
end.writeUInt32LE(centralDirectory.length, 12)
end.writeUInt32LE(offset, 16)

mkdirSync(RELEASE_DIRECTORY, { recursive: true })
writeFileSync(outputPath, Buffer.concat([...parts, centralDirectory, end]))
console.log(outputPath)
