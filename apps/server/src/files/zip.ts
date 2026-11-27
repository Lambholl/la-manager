import { crc32 } from 'node:zlib'

/** zip 里的一项。 */
export interface ZipEntry {
  /** 相对归档的路径，段之间用 `/`；文件夹不带结尾的 `/`。 */
  readonly path: string
  readonly isDirectory: boolean
  readonly modifiedAtMs: number
  /** 文件开始写入前的字节数，达到 ZIP64_LIMIT 时这一项从开头就用 ZIP64 格式；文件夹为 0。 */
  readonly size: number
  /** 文件内容；文件夹为 undefined。 */
  readonly data: AsyncIterable<Uint8Array> | undefined
}

/** 普通 zip 字段能表示的上限（不含），大小、偏移达到它时要用 ZIP64 字段。 */
export const ZIP64_LIMIT = 0xffffffff
const ENTRY_COUNT_LIMIT = 0xffff

const LOCAL_HEADER_SIGNATURE = 0x04034b50
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50
const CENTRAL_HEADER_SIGNATURE = 0x02014b50
const ZIP64_END_SIGNATURE = 0x06064b50
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50
const END_SIGNATURE = 0x06054b50

const VERSION_DEFAULT = 20
const VERSION_ZIP64 = 45
// 高字节 3 表示 Unix，外部属性的高 16 位按 Unix 权限位解读。
const VERSION_MADE_BY = (3 << 8) | VERSION_ZIP64
const FLAG_DATA_DESCRIPTOR = 0x0008
const FLAG_UTF8 = 0x0800
const METHOD_STORE = 0
const FILE_MODE = 0o100644
const DIRECTORY_MODE = 0o040755
const MSDOS_DIRECTORY_ATTRIBUTE = 0x10
const ZIP64_EXTRA_ID = 0x0001
const TIMESTAMP_EXTRA_ID = 0x5455
const TIMESTAMP_HAS_MTIME = 1
const MAX_UNIX_SECONDS = 0xffffffff

interface CentralRecord {
  readonly name: Buffer
  readonly isDirectory: boolean
  readonly modifiedAtMs: number
  readonly crc: number
  readonly size: number
  readonly offset: number
  readonly isZip64: boolean
}

/** DOS 格式的本地日期和时间；早于 1980 年的按 1980-01-01 记。 */
function toDosDateTime(timeMs: number): { readonly date: number; readonly time: number } {
  const value = new Date(timeMs)
  const year = value.getFullYear()
  if (year < 1980) {
    return { date: (1 << 5) | 1, time: 0 }
  }
  return {
    date: (Math.min(year - 1980, 127) << 9) | ((value.getMonth() + 1) << 5) | value.getDate(),
    time: (value.getHours() << 11) | (value.getMinutes() << 5) | (value.getSeconds() >> 1),
  }
}

// 扩展时间戳字段带精确到秒的 UTC 修改时间；DOS 时间只精确到两秒，又是本地时间。
function timestampExtra(timeMs: number): Buffer {
  const extra = Buffer.alloc(9)
  extra.writeUInt16LE(TIMESTAMP_EXTRA_ID, 0)
  extra.writeUInt16LE(5, 2)
  extra.writeUInt8(TIMESTAMP_HAS_MTIME, 4)
  extra.writeUInt32LE(Math.min(Math.max(Math.floor(timeMs / 1000), 0), MAX_UNIX_SECONDS), 5)
  return extra
}

function zip64Extra(values: readonly number[]): Buffer {
  const extra = Buffer.alloc(4 + values.length * 8)
  extra.writeUInt16LE(ZIP64_EXTRA_ID, 0)
  extra.writeUInt16LE(values.length * 8, 2)
  values.forEach((value, index) => extra.writeBigUInt64LE(BigInt(value), 4 + index * 8))
  return extra
}

function localHeader(name: Buffer, entry: ZipEntry, isZip64: boolean): Buffer {
  const { date, time } = toDosDateTime(entry.modifiedAtMs)
  // 文件的 CRC 和大小写在内容之后的数据描述符里；ZIP64 的项在本地头里留出 8 字节的大小字段。
  const extra = Buffer.concat([
    ...(isZip64 ? [zip64Extra([0, 0])] : []),
    timestampExtra(entry.modifiedAtMs),
  ])
  const header = Buffer.alloc(30)
  header.writeUInt32LE(LOCAL_HEADER_SIGNATURE, 0)
  header.writeUInt16LE(isZip64 ? VERSION_ZIP64 : VERSION_DEFAULT, 4)
  header.writeUInt16LE(FLAG_UTF8 | (entry.isDirectory ? 0 : FLAG_DATA_DESCRIPTOR), 6)
  header.writeUInt16LE(METHOD_STORE, 8)
  header.writeUInt16LE(time, 10)
  header.writeUInt16LE(date, 12)
  const sizeField = isZip64 ? ZIP64_LIMIT : 0
  header.writeUInt32LE(sizeField, 18)
  header.writeUInt32LE(sizeField, 22)
  header.writeUInt16LE(name.length, 26)
  header.writeUInt16LE(extra.length, 28)
  return Buffer.concat([header, name, extra])
}

function dataDescriptor(crc: number, size: number, isZip64: boolean): Buffer {
  const descriptor = Buffer.alloc(isZip64 ? 24 : 16)
  descriptor.writeUInt32LE(DATA_DESCRIPTOR_SIGNATURE, 0)
  descriptor.writeUInt32LE(crc, 4)
  if (isZip64) {
    descriptor.writeBigUInt64LE(BigInt(size), 8)
    descriptor.writeBigUInt64LE(BigInt(size), 16)
  } else {
    descriptor.writeUInt32LE(size, 8)
    descriptor.writeUInt32LE(size, 12)
  }
  return descriptor
}

function centralHeader(record: CentralRecord): Buffer {
  const { date, time } = toDosDateTime(record.modifiedAtMs)
  const isOffsetZip64 = record.offset >= ZIP64_LIMIT
  const zip64Values = [
    ...(record.isZip64 ? [record.size, record.size] : []),
    ...(isOffsetZip64 ? [record.offset] : []),
  ]
  const extra = Buffer.concat([
    ...(zip64Values.length > 0 ? [zip64Extra(zip64Values)] : []),
    timestampExtra(record.modifiedAtMs),
  ])
  const header = Buffer.alloc(46)
  header.writeUInt32LE(CENTRAL_HEADER_SIGNATURE, 0)
  header.writeUInt16LE(VERSION_MADE_BY, 4)
  header.writeUInt16LE(zip64Values.length > 0 ? VERSION_ZIP64 : VERSION_DEFAULT, 6)
  header.writeUInt16LE(FLAG_UTF8 | (record.isDirectory ? 0 : FLAG_DATA_DESCRIPTOR), 8)
  header.writeUInt16LE(METHOD_STORE, 10)
  header.writeUInt16LE(time, 12)
  header.writeUInt16LE(date, 14)
  header.writeUInt32LE(record.crc, 16)
  header.writeUInt32LE(record.isZip64 ? ZIP64_LIMIT : record.size, 20)
  header.writeUInt32LE(record.isZip64 ? ZIP64_LIMIT : record.size, 24)
  header.writeUInt16LE(record.name.length, 28)
  header.writeUInt16LE(extra.length, 30)
  const attributes = record.isDirectory
    ? ((DIRECTORY_MODE << 16) | MSDOS_DIRECTORY_ATTRIBUTE) >>> 0
    : (FILE_MODE << 16) >>> 0
  header.writeUInt32LE(attributes, 38)
  header.writeUInt32LE(isOffsetZip64 ? ZIP64_LIMIT : record.offset, 42)
  return Buffer.concat([header, record.name, extra])
}

function endRecords(entryCount: number, directoryOffset: number, directorySize: number): Buffer {
  const isZip64 =
    entryCount >= ENTRY_COUNT_LIMIT ||
    directoryOffset >= ZIP64_LIMIT ||
    directorySize >= ZIP64_LIMIT
  const end = Buffer.alloc(22)
  end.writeUInt32LE(END_SIGNATURE, 0)
  end.writeUInt16LE(Math.min(entryCount, ENTRY_COUNT_LIMIT), 8)
  end.writeUInt16LE(Math.min(entryCount, ENTRY_COUNT_LIMIT), 10)
  end.writeUInt32LE(Math.min(directorySize, ZIP64_LIMIT), 12)
  end.writeUInt32LE(Math.min(directoryOffset, ZIP64_LIMIT), 16)
  if (!isZip64) {
    return end
  }
  const zip64End = Buffer.alloc(56)
  zip64End.writeUInt32LE(ZIP64_END_SIGNATURE, 0)
  zip64End.writeBigUInt64LE(44n, 4)
  zip64End.writeUInt16LE(VERSION_MADE_BY, 12)
  zip64End.writeUInt16LE(VERSION_ZIP64, 14)
  zip64End.writeBigUInt64LE(BigInt(entryCount), 24)
  zip64End.writeBigUInt64LE(BigInt(entryCount), 32)
  zip64End.writeBigUInt64LE(BigInt(directorySize), 40)
  zip64End.writeBigUInt64LE(BigInt(directoryOffset), 48)
  const locator = Buffer.alloc(20)
  locator.writeUInt32LE(ZIP64_LOCATOR_SIGNATURE, 0)
  locator.writeBigUInt64LE(BigInt(directoryOffset + directorySize), 8)
  locator.writeUInt32LE(1, 16)
  return Buffer.concat([zip64End, locator, end])
}

/**
 * 把条目依次写成不压缩的 zip，边读条目边产出字节。文件名按 UTF-8 写入并带 UTF-8 标记；
 * 大小、偏移或条目数超出普通字段时用 ZIP64。内存占用随条目数增长，不随文件大小增长。
 *
 * @throws Error 文件写入时达到 ZIP64_LIMIT，而开始时的 size 没有达到时抛出；条目内容出错时抛出它的错误。
 */
export async function* writeZip(entries: AsyncIterable<ZipEntry>): AsyncGenerator<Buffer> {
  const records: CentralRecord[] = []
  let offset = 0
  for await (const entry of entries) {
    const name = Buffer.from(entry.isDirectory ? `${entry.path}/` : entry.path, 'utf8')
    const isZip64 = !entry.isDirectory && entry.size >= ZIP64_LIMIT
    const header = localHeader(name, entry, isZip64)
    const entryOffset = offset
    yield header
    offset += header.length
    let crc = 0
    let size = 0
    if (entry.data !== undefined) {
      for await (const chunk of entry.data) {
        crc = crc32(chunk, crc)
        size += chunk.byteLength
        offset += chunk.byteLength
        yield Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      }
      if (!isZip64 && size >= ZIP64_LIMIT) {
        throw new Error(`File grew past the ZIP64 limit while archiving: ${entry.path}`)
      }
      const descriptor = dataDescriptor(crc, size, isZip64)
      yield descriptor
      offset += descriptor.length
    }
    records.push({
      name,
      isDirectory: entry.isDirectory,
      modifiedAtMs: entry.modifiedAtMs,
      crc,
      size,
      offset: entryOffset,
      isZip64,
    })
  }
  const directoryOffset = offset
  let directorySize = 0
  for (const record of records) {
    const header = centralHeader(record)
    yield header
    directorySize += header.length
  }
  yield endRecords(records.length, directoryOffset, directorySize)
}
