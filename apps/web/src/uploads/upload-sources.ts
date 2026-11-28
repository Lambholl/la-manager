import type { UploadSource } from './upload-queue.ts'

/** 把文件选择框选中的文件转成上传项；选择文件夹时名称含文件夹本身和子文件夹。 */
export function getInputSources(files: FileList): UploadSource[] {
  return Array.from(files, (file) => ({
    file,
    // 选择文件夹时浏览器在 webkitRelativePath 里给出相对选中文件夹上一级的路径；选择文件时为空字符串。
    name: file.webkitRelativePath === '' ? file.name : file.webkitRelativePath,
  }))
}

function readFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject))
}

async function collectEntry(entry: FileSystemEntry, sources: UploadSource[]): Promise<void> {
  if (entry.isFile) {
    // fullPath 以 `/` 开头，是相对拖进来的那一层的路径。
    sources.push({
      file: await readFile(entry as FileSystemFileEntry),
      name: entry.fullPath.slice(1),
    })
    return
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    // readEntries 每次只返回一部分条目，返回空数组时才读完。
    for (;;) {
      const children = await readEntries(reader)
      if (children.length === 0) {
        return
      }
      for (const child of children) {
        await collectEntry(child, sources)
      }
    }
  }
}

/**
 * 读出拖放进来的文件，文件夹展开为其中各级子文件夹里的文件，名称含文件夹本身。
 * 必须在 drop 事件的处理函数里同步调用：事件结束后 dataTransfer 里的条目就读不到了。
 *
 * @throws DOMException 读取文件或文件夹失败时拒绝。
 */
export function readDroppedSources(dataTransfer: DataTransfer): Promise<UploadSource[]> {
  const entries: FileSystemEntry[] = []
  const looseFiles: File[] = []
  for (const item of Array.from(dataTransfer.items)) {
    if (item.kind !== 'file') {
      continue
    }
    const entry = item.webkitGetAsEntry()
    const file = entry === null ? item.getAsFile() : null
    if (entry !== null) {
      entries.push(entry)
    } else if (file !== null) {
      looseFiles.push(file)
    }
  }
  return (async () => {
    const sources: UploadSource[] = looseFiles.map((file) => ({ file, name: file.name }))
    for (const entry of entries) {
      await collectEntry(entry, sources)
    }
    return sources
  })()
}
