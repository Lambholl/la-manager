import { randomBytes } from 'node:crypto'
import { lstat, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { TRASH_DIRECTORY_NAME } from './exclusion.ts'

// 回收站里每一项是一个文件夹 `<id>/`，其中 INFO_FILE_NAME 记录原路径和删除时间，
// 被删除的条目改名为 ITEM_FILE_NAME，这样原名称不会和 INFO_FILE_NAME 冲突。
const INFO_FILE_NAME = 'info.json'
const ITEM_FILE_NAME = 'item'
const ID_RANDOM_BYTES = 4
const ID_PATTERN = /^\d+-[0-9a-f]+$/
const TRASH_DIRECTORY_MODE = 0o700

const trashInfoSchema = z.object({ path: z.string(), deletedAtMs: z.number() })

/** 回收站一项的记录。 */
export interface TrashInfo {
  /** 删除前相对根目录的路径，段之间用 `/` 分隔。 */
  readonly path: string
  readonly deletedAtMs: number
}

/** 回收站一项在磁盘上的位置。 */
export interface TrashSlot {
  readonly id: string
  /** 这一项的文件夹。 */
  readonly directory: string
  /** 被删除的条目。 */
  readonly item: string
}

/** 根目录的回收站文件夹。 */
export function getTrashPath(rootRealPath: string): string {
  return join(rootRealPath, TRASH_DIRECTORY_NAME)
}

/**
 * 回收站里某一项的位置。不检查是否存在。
 *
 * @returns id 不是回收站生成的格式时返回 null。
 */
export function getTrashSlot(rootRealPath: string, id: string): TrashSlot | null {
  if (!ID_PATTERN.test(id)) {
    return null
  }
  const directory = join(getTrashPath(rootRealPath), id)
  return { id, directory, item: join(directory, ITEM_FILE_NAME) }
}

/**
 * 在回收站里建一项并写好记录，被删除的条目由调用方改名到返回的 item 位置。回收站文件夹不存在时以 0700 权限新建。
 *
 * @throws Error 回收站的位置上已有不是文件夹的条目（包括符号链接）时抛出。
 */
export async function createTrashSlot(rootRealPath: string, info: TrashInfo): Promise<TrashSlot> {
  const trashPath = getTrashPath(rootRealPath)
  await mkdir(trashPath, { mode: TRASH_DIRECTORY_MODE }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error
    }
  })
  // 回收站被换成指向别处的符号链接时，删除的内容会落到根目录之外。
  if (!(await lstat(trashPath)).isDirectory()) {
    throw new Error(`Trash is not a directory: ${trashPath}`)
  }
  const id = `${info.deletedAtMs}-${randomBytes(ID_RANDOM_BYTES).toString('hex')}`
  const slot = getTrashSlot(rootRealPath, id) as TrashSlot
  await mkdir(slot.directory)
  await writeFile(join(slot.directory, INFO_FILE_NAME), JSON.stringify(info))
  return slot
}

/**
 * 读出回收站一项的记录。
 *
 * @returns 这一项不存在，或记录缺失、格式不对时返回 null。
 */
export async function readTrashInfo(slot: TrashSlot): Promise<TrashInfo | null> {
  let text: string
  try {
    text = await readFile(join(slot.directory, INFO_FILE_NAME), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null
    }
    throw error
  }
  const result = trashInfoSchema.safeParse(json)
  return result.success ? result.data : null
}

/** 列出回收站里各项的 id；回收站不存在时为空。 */
export async function listTrashIds(rootRealPath: string): Promise<string[]> {
  try {
    return (await readdir(getTrashPath(rootRealPath))).filter((name) => ID_PATTERN.test(name))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw error
  }
}

/** 删除回收站里的一项。 */
export async function removeTrashSlot(slot: TrashSlot): Promise<void> {
  await rm(slot.directory, { recursive: true, force: true })
}

/** 删除整个回收站文件夹，包括无法识别的内容。 */
export async function removeTrash(rootRealPath: string): Promise<void> {
  await rm(getTrashPath(rootRealPath), { recursive: true, force: true })
}
