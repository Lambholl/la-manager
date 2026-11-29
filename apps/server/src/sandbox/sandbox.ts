import { constants } from 'node:fs'
import type { Stats } from 'node:fs'
import {
  copyFile,
  lstat,
  mkdir,
  open,
  readdir,
  readlink,
  realpath,
  rename,
  rm,
  stat,
  symlink,
} from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { basename, dirname, join, relative, sep } from 'node:path'
import type { Config } from '../config/schema.ts'
import { platform } from '../platform/index.ts'
import { SandboxError } from './errors.ts'
import { ExclusionMatcher } from './exclusion.ts'
import { assertEntryName, splitRelativePath } from './relative-path.ts'
import {
  createTrashSlot,
  getTrashSlot,
  listTrashIds,
  readTrashInfo,
  removeTrash,
  removeTrashSlot,
} from './trash.ts'
import type { TrashSlot } from './trash.ts'
import { createUploadId, ensureUploadDirectory, removeUploadDirectory } from './uploads.ts'

declare const resolvedBrand: unique symbol
declare const createTargetBrand: unique symbol
declare const entryBrand: unique symbol
declare const uploadBrand: unique symbol

interface SandboxRoot {
  readonly name: string
  readonly realPath: string
  readonly matcher: ExclusionMatcher
}

/** 经路径沙箱检查的已存在路径，只能由 Sandbox 创建。 */
export interface ResolvedPath {
  readonly [resolvedBrand]: true
  /** 请求里的根目录名。 */
  readonly rootName: string
  /** 请求里的路径段，相对 rootName。 */
  readonly segments: readonly string[]
  /** 解析掉全部符号链接后的绝对路径。 */
  readonly realPath: string
  readonly isDirectory: boolean
}

/** 经路径沙箱检查的新建位置：父文件夹已存在，自身尚未检查是否存在。只能由 Sandbox 创建。 */
export interface CreateTarget {
  readonly [createTargetBrand]: true
  readonly rootName: string
  readonly segments: readonly string[]
  /** 父文件夹的真实路径加上新名称。 */
  readonly realPath: string
}

/** 经路径沙箱检查的已存在条目本身：最后一级是符号链接时指链接，不跟随。只能由 Sandbox 创建。 */
export interface ResolvedEntry {
  readonly [entryBrand]: true
  readonly rootName: string
  readonly segments: readonly string[]
  /** 父文件夹的真实路径加上条目名称；条目是符号链接时指链接本身。 */
  readonly path: string
  /** 解析掉全部符号链接后的绝对路径；目标不存在的符号链接为 path。 */
  readonly realPath: string
  readonly entry: DirectoryEntry
}

/** 上传中的文件：内容先写进根目录上传文件夹里的临时文件，写完后放到目标位置。只能由 Sandbox 创建。 */
export interface UploadFile {
  readonly [uploadBrand]: true
  /** 随机生成的标识，32 个十六进制字符。 */
  readonly id: string
  /** 临时文件的绝对路径。 */
  readonly path: string
}

/** 文件夹里的一个条目。 */
export interface DirectoryEntry {
  readonly name: string
  /** 符号链接按目标的类型；FIFO、套接字、设备文件、目标不存在的符号链接和读不了属性的条目为 other。 */
  readonly kind: 'file' | 'directory' | 'other'
  readonly isSymlink: boolean
  /** 字节数；kind 为 other 时为 0。 */
  readonly size: number
  readonly modifiedAtMs: number
}

/** 回收站里的一项。 */
export interface TrashItem {
  readonly id: string
  /** 删除前相对根目录的路径段。 */
  readonly segments: readonly string[]
  readonly deletedAtMs: number
  /** 被删除的条目；name 为删除前的名称。 */
  readonly entry: DirectoryEntry
}

/** walk 返回的一个条目。 */
export interface WalkEntry extends DirectoryEntry {
  /** 条目相对根目录的路径段。 */
  readonly segments: readonly string[]
}

interface DescribedEntry {
  readonly entry: DirectoryEntry
  readonly realPath: string
}

function isWithin(parent: string, child: string): boolean {
  // 文件系统根（`/`、`D:\`、UNC 共享根）本身以分隔符结尾，不能再加一个。
  const prefix = parent.endsWith(sep) ? parent : parent + sep
  return child === parent || child.startsWith(prefix)
}

function getErrorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code
}

function isMissing(error: unknown): boolean {
  const code = getErrorCode(error)
  return code === 'ENOENT' || code === 'ENOTDIR'
}

// Windows 上 pagefile.sys 等被系统独占的文件 lstat 返回 EINVAL 或 EBUSY，没有权限的条目返回 EPERM 或 EACCES。
function isUnreadableEntry(error: unknown): boolean {
  const code = getErrorCode(error)
  return code === 'EINVAL' || code === 'EBUSY' || code === 'EPERM' || code === 'EACCES'
}

// 与 Linux 上 O_NOFOLLOW 遇到符号链接时的错误相同，调用方不用区分平台。
function createSymlinkLoopError(path: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`ELOOP: symbolic link not followed: ${path}`), {
    code: 'ELOOP',
    path,
  })
}

/** 两个路径的最后一级是否是同一个条目（同一文件系统上的同一个文件标识）。 */
async function isSameEntry(first: string, second: string): Promise<boolean> {
  const [firstStats, secondStats] = await Promise.all([
    lstat(first, { bigint: true }),
    lstat(second, { bigint: true }),
  ])
  return firstStats.dev === secondStats.dev && firstStats.ino === secondStats.ino
}

function toCrossDeviceError(error: unknown, path: string): unknown {
  return getErrorCode(error) === 'EXDEV'
    ? new SandboxError('CROSS_DEVICE', `Cross-device rename: ${path}`, { cause: error })
    : error
}

/** 被移动或复制的文件夹（不是指向文件夹的符号链接）是否包含目标位置。 */
function isTargetInsideSource(source: ResolvedEntry, target: CreateTarget): boolean {
  return (
    source.entry.kind === 'directory' &&
    !source.entry.isSymlink &&
    isWithin(source.realPath, dirname(target.realPath))
  )
}

/**
 * 根目录内所有文件系统访问的入口：把“根目录名 + 相对路径”解析成真实路径，
 * 确认它在根目录内、不命中排除规则，并在解析结果上列目录、读写文件和新建、移动、复制条目。
 */
export class Sandbox {
  readonly #roots: ReadonlyMap<string, SandboxRoot>
  readonly #isSymlinkOutsideRootAllowed: boolean

  private constructor(
    roots: ReadonlyMap<string, SandboxRoot>,
    isSymlinkOutsideRootAllowed: boolean,
  ) {
    this.#roots = roots
    this.#isSymlinkOutsideRootAllowed = isSymlinkOutsideRootAllowed
  }

  /**
   * 按配置创建路径沙箱，解析每个根目录的真实路径。
   *
   * @throws Error 某个根目录不存在或不是文件夹时抛出。
   */
  static async create(config: Config): Promise<Sandbox> {
    const roots = new Map<string, SandboxRoot>()
    for (const root of config.roots) {
      const realPath = await realpath(root.path)
      if (!(await stat(realPath)).isDirectory()) {
        throw new Error(`Root ${root.name} is not a directory: ${root.path}`)
      }
      roots.set(root.name, {
        name: root.name,
        realPath,
        matcher: new ExclusionMatcher([...config.exclude, ...root.exclude]),
      })
    }
    return new Sandbox(roots, config.allowSymlinkOutsideRoot)
  }

  /**
   * 解析一个已存在的路径。
   *
   * @param path 相对根目录的路径，写法见 splitRelativePath。
   * @throws SandboxError UNKNOWN_ROOT、INVALID_PATH、INVALID_NAME、NOT_FOUND、EXCLUDED、OUTSIDE_ROOT。
   */
  async resolve(rootName: string, path: string): Promise<ResolvedPath> {
    const root = this.#getRoot(rootName)
    const segments = splitRelativePath(path)
    // 先按请求路径检查上级文件夹：被排除的文件夹没有读取权限时，访问其中的路径会得到 EACCES，
    // 响应就和不存在的路径不同了。
    if (segments.length > 1 && root.matcher.isExcluded(segments.slice(0, -1), true)) {
      throw new SandboxError('EXCLUDED', `Excluded: ${rootName}/${path}`)
    }
    if (await this.#containsShortNameAlias(root.realPath, segments)) {
      throw new SandboxError('NOT_FOUND', `Short name alias: ${rootName}/${path}`)
    }
    let realPath: string
    let stats: Stats
    try {
      realPath = await realpath(join(root.realPath, ...segments))
      stats = await stat(realPath)
    } catch (error) {
      if (isMissing(error)) {
        throw new SandboxError('NOT_FOUND', `Not found: ${rootName}/${path}`, { cause: error })
      }
      throw error
    }
    const isDirectory = stats.isDirectory()
    // 请求路径和真实路径分别检查，经符号链接也到不了被排除的位置。
    if (root.matcher.isExcluded(segments, isDirectory)) {
      throw new SandboxError('EXCLUDED', `Excluded: ${rootName}/${path}`)
    }
    this.#checkRealPath(realPath, isDirectory)
    return { rootName, segments, realPath, isDirectory } as ResolvedPath
  }

  /**
   * 解析一个文件夹。
   *
   * @throws SandboxError 同 resolve；另有 NOT_A_DIRECTORY。
   */
  async resolveDirectory(rootName: string, path: string): Promise<ResolvedPath> {
    const resolved = await this.resolve(rootName, path)
    if (!resolved.isDirectory) {
      throw new SandboxError('NOT_A_DIRECTORY', `Not a directory: ${rootName}/${path}`)
    }
    return resolved
  }

  /**
   * 解析新建条目的位置：父文件夹必须已存在。不检查目标是否已存在，由写入操作处理。
   *
   * @param parentPath 父文件夹相对根目录的路径。
   * @param name 新条目的名称，一个路径段。
   * @param isDirectory 新条目是否为文件夹，决定以 `/` 结尾的排除规则是否匹配。
   * @throws SandboxError 同 resolveDirectory；名称不合法时为 INVALID_PATH 或 INVALID_NAME（同 assertEntryName）；新位置命中排除规则时为 TARGET_EXCLUDED；
   * 名称是已有条目的 8.3 短名时为 ALREADY_EXISTS。
   */
  async resolveCreateTarget(
    rootName: string,
    parentPath: string,
    name: string,
    isDirectory: boolean,
  ): Promise<CreateTarget> {
    assertEntryName(name)
    const parent = await this.resolveDirectory(rootName, parentPath)
    // 短名指向的条目可能被排除（如回收站目录），排除检查只认原名，所以不让短名作为新建位置。
    if (await this.#containsShortNameAlias(parent.realPath, [name])) {
      throw new SandboxError(
        'ALREADY_EXISTS',
        `Short name alias: ${rootName}/${parentPath}/${name}`,
      )
    }
    const segments: readonly string[] = [...parent.segments, name]
    const realPath = join(parent.realPath, name)
    if (this.#isTargetExcluded(this.#getRoot(rootName), segments, realPath, isDirectory)) {
      throw new SandboxError('TARGET_EXCLUDED', `Excluded: ${rootName}/${segments.join('/')}`)
    }
    return { rootName, segments, realPath } as CreateTarget
  }

  /**
   * 解析一个已存在的条目本身，供改名、移动和复制使用。条目能否访问和 list 的结果一致。
   *
   * @param path 条目相对根目录的路径，不能是根目录本身。
   * @throws SandboxError 同 resolveDirectory（作用于父文件夹）；条目不存在、被排除或在根目录之外时为 NOT_FOUND；
   * path 为根目录本身时为 INVALID_PATH。
   */
  async resolveEntry(rootName: string, path: string): Promise<ResolvedEntry> {
    const segments = splitRelativePath(path)
    const name = segments.at(-1)
    if (name === undefined) {
      throw new SandboxError('INVALID_PATH', `Not an entry: ${rootName}/${path}`)
    }
    const parent = await this.resolveDirectory(rootName, segments.slice(0, -1).join('/'))
    if (await this.#containsShortNameAlias(parent.realPath, [name])) {
      throw new SandboxError('NOT_FOUND', `Short name alias: ${rootName}/${path}`)
    }
    const described = await this.#describe(
      parent.realPath,
      parent.segments,
      this.#getRoot(rootName),
      name,
    )
    if (described === null) {
      throw new SandboxError('NOT_FOUND', `Not found: ${rootName}/${path}`)
    }
    return {
      rootName,
      segments,
      path: join(parent.realPath, name),
      realPath: described.realPath,
      entry: described.entry,
    } as ResolvedEntry
  }

  /** 新建位置上是否已有条目（包括目标不存在的符号链接）。 */
  async exists(target: CreateTarget): Promise<boolean> {
    try {
      await lstat(target.realPath)
      return true
    } catch (error) {
      if (isMissing(error)) {
        return false
      }
      throw error
    }
  }

  /**
   * 新建空文件夹。
   *
   * @throws SandboxError ALREADY_EXISTS：位置上已有条目。
   */
  async createDirectory(target: CreateTarget): Promise<void> {
    try {
      await mkdir(target.realPath)
    } catch (error) {
      throw this.#toWriteError(error, target)
    }
  }

  /**
   * 新建空文件。
   *
   * @throws SandboxError ALREADY_EXISTS：位置上已有条目。
   */
  async createFile(target: CreateTarget): Promise<void> {
    let handle: FileHandle
    try {
      // Windows 没有 O_NOFOLLOW（值为 undefined，按位或后不起作用）；位置上已有链接时 O_EXCL 同样让打开失败。
      handle = await open(
        target.realPath,
        constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
      )
    } catch (error) {
      throw this.#toWriteError(error, target)
    }
    await handle.close()
  }

  /**
   * 把条目移动到新位置（改名也用它）。条目是符号链接时移动链接本身。在不区分大小写的文件系统上，
   * 新位置只是同一条目换了大小写时直接改名。
   *
   * @throws SandboxError ALREADY_EXISTS：新位置上已有另一个条目；CROSS_DEVICE：新位置在另一个文件系统；
   * TARGET_INSIDE_SOURCE：新位置在被移动的文件夹里面。
   */
  async move(source: ResolvedEntry, target: CreateTarget): Promise<void> {
    if (isTargetInsideSource(source, target)) {
      throw new SandboxError('TARGET_INSIDE_SOURCE', `Into itself: ${target.realPath}`)
    }
    // rename 会直接替换已有的文件，所以先检查。两步之间新出现的同名文件会被替换。
    if ((await this.exists(target)) && !(await this.#isCaseOnlyRename(source, target))) {
      throw new SandboxError('ALREADY_EXISTS', `Already exists: ${target.realPath}`)
    }
    try {
      await rename(source.path, target.realPath)
    } catch (error) {
      throw toCrossDeviceError(error, target.realPath)
    }
  }

  /**
   * 确认移动或复制 source 时可以覆盖 existing，在删除 existing 之前调用。
   *
   * @throws SandboxError SOURCE_INSIDE_TARGET：existing 是 source 本身或包含 source；
   * TARGET_INSIDE_SOURCE：existing 在被移动或复制的文件夹里面。
   */
  assertCanReplace(existing: ResolvedEntry, source: ResolvedEntry): void {
    if (
      source.entry.kind === 'directory' &&
      !source.entry.isSymlink &&
      isWithin(source.realPath, dirname(existing.path))
    ) {
      throw new SandboxError('TARGET_INSIDE_SOURCE', `Into itself: ${existing.path}`)
    }
    if (isWithin(existing.path, source.path)) {
      throw new SandboxError('SOURCE_INSIDE_TARGET', `Replacing the source: ${existing.path}`)
    }
  }

  /**
   * 彻底删除条目。文件夹连同内容一起删除；符号链接只删链接本身。
   *
   * @throws SandboxError CONTAINS_EXCLUDED：文件夹里有 list 不会返回的条目。
   */
  async remove(entry: ResolvedEntry): Promise<void> {
    await this.#assertNoHiddenContent(entry)
    await rm(entry.path, { recursive: true })
  }

  /**
   * 把条目移入所在根目录的回收站，记下原路径和 deletedAtMs。符号链接移入链接本身。
   *
   * @throws SandboxError CONTAINS_EXCLUDED：同 remove；CROSS_DEVICE：条目和回收站不在同一个文件系统。
   */
  async moveToTrash(entry: ResolvedEntry, deletedAtMs: number): Promise<void> {
    await this.#assertNoHiddenContent(entry)
    const root = this.#getRoot(entry.rootName)
    const slot = await createTrashSlot(root.realPath, {
      path: entry.segments.join('/'),
      deletedAtMs,
    })
    try {
      await rename(entry.path, slot.item)
    } catch (error) {
      await removeTrashSlot(slot)
      throw toCrossDeviceError(error, entry.path)
    }
  }

  /** 列出根目录回收站里的各项；记录缺失或损坏的项不列出。结果不排序。 */
  async listTrash(rootName: string): Promise<TrashItem[]> {
    const root = this.#getRoot(rootName)
    const items: TrashItem[] = []
    for (const id of await listTrashIds(root.realPath)) {
      const item = await this.#readTrashItem(root, id)
      if (item !== null) {
        items.push(item)
      }
    }
    return items
  }

  /**
   * 读出回收站里的一项。
   *
   * @throws SandboxError NOT_FOUND：没有这一项，或它的记录缺失、损坏。
   */
  async getTrashItem(rootName: string, id: string): Promise<TrashItem> {
    const item = await this.#readTrashItem(this.#getRoot(rootName), id)
    if (item === null) {
      throw new SandboxError('NOT_FOUND', `Not in trash: ${rootName}/${id}`)
    }
    return item
  }

  /**
   * 把回收站里的一项还原到 target。
   *
   * @throws SandboxError NOT_FOUND：同 getTrashItem；ALREADY_EXISTS：target 上已有条目；
   * CROSS_DEVICE：target 和回收站不在同一个文件系统。
   */
  async restoreFromTrash(rootName: string, id: string, target: CreateTarget): Promise<void> {
    const slot = this.#getTrashSlot(rootName, id)
    if ((await readTrashInfo(slot)) === null) {
      throw new SandboxError('NOT_FOUND', `Not in trash: ${rootName}/${id}`)
    }
    // rename 会直接替换已有的文件，所以先检查。
    if (await this.exists(target)) {
      throw new SandboxError('ALREADY_EXISTS', `Already exists: ${target.realPath}`)
    }
    try {
      await rename(slot.item, target.realPath)
    } catch (error) {
      throw toCrossDeviceError(error, target.realPath)
    }
    await removeTrashSlot(slot)
  }

  /**
   * 彻底删除回收站里的一项。
   *
   * @throws SandboxError NOT_FOUND：同 getTrashItem；CONTAINS_EXCLUDED：按原路径判断，其中有被排除的内容。
   */
  async purgeTrashItem(rootName: string, id: string): Promise<void> {
    const root = this.#getRoot(rootName)
    const item = await this.getTrashItem(rootName, id)
    const slot = this.#getTrashSlot(rootName, id)
    if (await this.#trashItemContainsHidden(root, item, slot)) {
      throw new SandboxError('CONTAINS_EXCLUDED', `Contains excluded content: ${slot.item}`)
    }
    await removeTrashSlot(slot)
  }

  /**
   * 清空根目录的回收站，包括记录缺失或损坏的项。
   *
   * @throws SandboxError CONTAINS_EXCLUDED：有一项按原路径判断含被排除的内容，此时什么都不删。
   */
  async emptyTrash(rootName: string): Promise<void> {
    const root = this.#getRoot(rootName)
    for (const item of await this.listTrash(rootName)) {
      if (await this.#trashItemContainsHidden(root, item, this.#getTrashSlot(rootName, item.id))) {
        throw new SandboxError(
          'CONTAINS_EXCLUDED',
          `Trash item contains excluded content: ${item.id}`,
        )
      }
    }
    await removeTrash(root.realPath)
  }

  /**
   * 把条目复制到新位置。文件夹连同内容一起复制，跳过 list 不返回的条目、在新位置命中排除规则的条目，
   * 以及 FIFO、套接字和设备文件；符号链接复制链接本身。复制中途出错时，已复制的部分留在新位置。
   *
   * @throws SandboxError ALREADY_EXISTS：新位置上已有条目；TARGET_INSIDE_SOURCE：新位置在被复制的文件夹里面；
   * NOT_A_FILE：条目是 FIFO、套接字或设备文件；SYMLINK_NOT_PERMITTED：要复制符号链接，但服务进程不能在新位置创建链接。
   */
  async copy(source: ResolvedEntry, target: CreateTarget): Promise<void> {
    if (isTargetInsideSource(source, target)) {
      throw new SandboxError('TARGET_INSIDE_SOURCE', `Into itself: ${target.realPath}`)
    }
    if (source.entry.kind === 'other' && !source.entry.isSymlink) {
      throw new SandboxError('NOT_A_FILE', `Not a file: ${source.path}`)
    }
    try {
      await this.#copyEntry(
        { path: source.path, realPath: source.realPath, entry: source.entry },
        source.segments,
        this.#getRoot(source.rootName),
        target.realPath,
        target.segments,
        this.#getRoot(target.rootName),
      )
    } catch (error) {
      throw this.#toWriteError(error, target)
    }
  }

  /**
   * 列出文件夹里能访问的条目：请求路径或真实路径被排除的条目、指向所有根目录之外的符号链接（配置不允许时）不出现在结果里。
   * 结果不排序。
   */
  async list(directory: ResolvedPath): Promise<DirectoryEntry[]> {
    const root = this.#getRoot(directory.rootName)
    const described = await this.#describeChildren(directory.realPath, directory.segments, root)
    return described.map(({ entry }) => entry)
  }

  /**
   * 遍历文件夹的全部子孙条目。不返回、也不进入 list 会跳过的条目；经符号链接回到已遍历过的文件夹时不再进入；
   * 遍历途中消失或没有读取权限的文件夹跳过。结果不排序。
   *
   * @param signal 中止后不再读取新的文件夹，遍历随即结束。
   */
  async *walk(directory: ResolvedPath, signal?: AbortSignal): AsyncGenerator<WalkEntry> {
    const root = this.#getRoot(directory.rootName)
    const visited = new Set([directory.realPath])
    const pending = [{ realPath: directory.realPath, segments: directory.segments }]
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      if (signal?.aborted === true) {
        return
      }
      let children: DescribedEntry[]
      try {
        children = await this.#describeChildren(next.realPath, next.segments, root)
      } catch (error) {
        const code = getErrorCode(error)
        if (isMissing(error) || code === 'EACCES' || code === 'EPERM') {
          continue
        }
        throw error
      }
      for (const { entry, realPath } of children) {
        const segments = [...next.segments, entry.name]
        yield { ...entry, segments }
        if (entry.kind === 'directory' && !visited.has(realPath)) {
          visited.add(realPath)
          pending.push({ realPath, segments })
        }
      }
    }
  }

  /**
   * 以只读方式打开解析过的普通文件。最后一级路径在解析之后被换成符号链接时打开失败。
   *
   * @returns 文件句柄，由调用方关闭。
   * @throws SandboxError NOT_A_FILE：不是普通文件。
   */
  async openForRead(file: ResolvedPath): Promise<FileHandle> {
    return this.#openRegularFile(file, constants.O_RDONLY)
  }

  /**
   * 读出解析过的普通文件的全部内容。
   *
   * @throws SandboxError NOT_A_FILE：不是普通文件；TOO_LARGE：超过 maxBytes 字节。
   */
  async readFile(file: ResolvedPath, maxBytes: number): Promise<Buffer> {
    const handle = await this.#openRegularFile(file, constants.O_RDONLY)
    try {
      if ((await handle.stat()).size > maxBytes) {
        throw new SandboxError('TOO_LARGE', `Too large: ${file.realPath}`)
      }
      return await handle.readFile()
    } finally {
      await handle.close()
    }
  }

  /**
   * 用 data 替换解析过的普通文件的内容。原地写入，文件的所有者、权限和硬链接保持不变。
   *
   * @throws SandboxError NOT_A_FILE：不是普通文件。
   */
  async writeFile(file: ResolvedPath, data: Uint8Array): Promise<void> {
    const handle = await this.#openRegularFile(file, constants.O_WRONLY)
    try {
      await handle.truncate(0)
      await handle.writeFile(data)
    } finally {
      await handle.close()
    }
  }

  /**
   * 为上传到 directory 里的文件新建一个空的临时文件。
   *
   * @throws SandboxError CROSS_DEVICE：directory 和上传文件夹不在同一个文件系统。
   */
  async createUpload(directory: ResolvedPath): Promise<UploadFile> {
    // 按真实路径取根目录：经符号链接到达另一个根目录里的文件夹时，用那个根目录的上传文件夹，
    // 完成时的改名才不会跨文件系统。
    const root = this.#findOwner(directory.realPath) ?? this.#getRoot(directory.rootName)
    const uploadDirectory = await ensureUploadDirectory(root.realPath)
    if ((await stat(uploadDirectory)).dev !== (await stat(directory.realPath)).dev) {
      throw new SandboxError('CROSS_DEVICE', `Upload across devices: ${directory.realPath}`)
    }
    const id = createUploadId()
    const path = join(uploadDirectory, id)
    const handle = await open(
      path,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
    )
    await handle.close()
    return { id, path } as UploadFile
  }

  /**
   * 把 data 写进上传中的文件，从第 offset 个字节开始，覆盖这个范围里已有的内容。
   *
   * @returns 写入的字节数。
   * @throws SandboxError TOO_LARGE：data 超过 maxBytes 字节，此时已写入的部分留在文件里。
   * data 出错时抛出它的错误，已写入的部分同样留在文件里。
   */
  async writeUpload(
    file: UploadFile,
    offset: number,
    data: AsyncIterable<Uint8Array>,
    maxBytes: number,
  ): Promise<number> {
    const handle = await this.#openWithoutFollowing(file.path, constants.O_WRONLY)
    let writtenBytes = 0
    try {
      for await (const chunk of data) {
        if (writtenBytes + chunk.byteLength > maxBytes) {
          throw new SandboxError('TOO_LARGE', `Upload chunk too large: ${file.path}`)
        }
        await handle.write(chunk, 0, chunk.byteLength, offset + writtenBytes)
        writtenBytes += chunk.byteLength
      }
    } finally {
      await handle.close()
    }
    return writtenBytes
  }

  /**
   * 把上传中的文件放到 target。
   *
   * @throws SandboxError ALREADY_EXISTS：target 上已有条目；CROSS_DEVICE：target 和临时文件不在同一个文件系统。
   */
  async completeUpload(file: UploadFile, target: CreateTarget): Promise<void> {
    // rename 会直接替换已有的文件，所以先检查。两步之间新出现的同名文件会被替换。
    if (await this.exists(target)) {
      throw new SandboxError('ALREADY_EXISTS', `Already exists: ${target.realPath}`)
    }
    try {
      await rename(file.path, target.realPath)
    } catch (error) {
      throw toCrossDeviceError(error, target.realPath)
    }
  }

  /** 删除上传中的文件；文件已不存在时什么都不做。 */
  async discardUpload(file: UploadFile): Promise<void> {
    await rm(file.path, { force: true })
  }

  /** 删除各根目录上传文件夹里的全部内容。 */
  async clearUploads(): Promise<void> {
    for (const root of this.#roots.values()) {
      await removeUploadDirectory(root.realPath)
    }
  }

  async #openRegularFile(file: ResolvedPath, flags: number): Promise<FileHandle> {
    // O_NONBLOCK：解析后被换成 FIFO 时，打开不会一直等待另一端。Windows 的文件系统里没有 FIFO，
    // constants.O_NONBLOCK 为 undefined，按位或后不起作用。
    const handle = await this.#openWithoutFollowing(file.realPath, flags | constants.O_NONBLOCK)
    if (!(await handle.stat()).isFile()) {
      await handle.close()
      throw new SandboxError('NOT_A_FILE', `Not a file: ${file.realPath}`)
    }
    return handle
  }

  // 打开文件，最后一级路径是符号链接或目录联接时以 ELOOP 失败。
  async #openWithoutFollowing(path: string, flags: number): Promise<FileHandle> {
    if (platform.hasNoFollowFlag) {
      return open(path, flags | constants.O_NOFOLLOW)
    }
    // 没有 O_NOFOLLOW：先确认最后一级不是链接，打开后再比较文件标识。两步之间路径被换成链接时，
    // 打开的是链接的目标，文件标识与 lstat 看到的不同。
    const before = await lstat(path, { bigint: true })
    if (before.isSymbolicLink()) {
      throw createSymlinkLoopError(path)
    }
    const handle = await open(path, flags)
    try {
      const after = await handle.stat({ bigint: true })
      if (after.dev !== before.dev || after.ino !== before.ino) {
        throw createSymlinkLoopError(path)
      }
    } catch (error) {
      await handle.close()
      throw error
    }
    return handle
  }

  // 只在同一文件夹里改大小写时成立：不区分大小写的文件系统上，新位置的 lstat 找到的就是源条目本身。
  // 名称必须按 Platform.areNamesEqual 相等，否则指向同一个 inode 的硬链接也会被当成同一条目。
  async #isCaseOnlyRename(source: ResolvedEntry, target: CreateTarget): Promise<boolean> {
    return (
      dirname(source.path) === dirname(target.realPath) &&
      platform.areNamesEqual(basename(source.path), basename(target.realPath)) &&
      (await isSameEntry(source.path, target.realPath))
    )
  }

  /**
   * 路径段里有没有 8.3 短名：段含 `~`、条目存在，但所在文件夹里没有这个名字（按 Platform.areNamesEqual 比较）。
   * 只在 Platform.hasShortNameAliases 为 true 时检查。
   *
   * @param basePath 第一段所在文件夹的真实路径。
   */
  async #containsShortNameAlias(basePath: string, segments: readonly string[]): Promise<boolean> {
    if (!platform.hasShortNameAliases) {
      return false
    }
    for (const [index, segment] of segments.entries()) {
      if (!segment.includes('~')) {
        continue
      }
      const directoryPath = join(basePath, ...segments.slice(0, index))
      let names: string[]
      try {
        await lstat(join(directoryPath, segment))
        names = await readdir(directoryPath)
      } catch (error) {
        // 不存在的路径交给后面的解析报 NOT_FOUND，或作为新建位置。
        if (isMissing(error)) {
          return false
        }
        throw error
      }
      if (!names.some((name) => platform.areNamesEqual(name, segment))) {
        return true
      }
    }
    return false
  }

  // 复制链接本身。Windows 上创建符号链接要按目标类型指定 file 或 dir，其他系统忽略类型。
  async #copySymlink(linkPath: string, targetPath: string, isDirectory: boolean): Promise<void> {
    const linkTarget = await readlink(linkPath)
    try {
      await symlink(linkTarget, targetPath, isDirectory ? 'dir' : 'file')
      return
    } catch (error) {
      if (getErrorCode(error) !== 'EPERM') {
        throw error
      }
    }
    // Windows 上没有创建符号链接的权限（未开启开发者模式且不是管理员）时，指向文件夹的链接改用目录联接，
    // 它不需要特权；Node 把相对路径的目标换算成相对链接所在文件夹的绝对路径。
    if (isDirectory) {
      try {
        await symlink(linkTarget, targetPath, 'junction')
        return
      } catch (error) {
        if (getErrorCode(error) !== 'EPERM') {
          throw error
        }
      }
    }
    throw new SandboxError('SYMLINK_NOT_PERMITTED', `Cannot create symbolic link: ${targetPath}`)
  }

  async #copyEntry(
    source: DescribedEntry & { readonly path: string },
    sourceSegments: readonly string[],
    sourceRoot: SandboxRoot,
    targetPath: string,
    targetSegments: readonly string[],
    targetRoot: SandboxRoot,
  ): Promise<void> {
    const { entry } = source
    if (entry.isSymlink) {
      await this.#copySymlink(source.path, targetPath, entry.kind === 'directory')
      return
    }
    if (entry.kind === 'file') {
      await copyFile(source.realPath, targetPath, constants.COPYFILE_EXCL)
      return
    }
    if (entry.kind !== 'directory') {
      return
    }
    const { mode } = await stat(source.realPath)
    await mkdir(targetPath, { mode: mode & 0o7777 })
    for (const child of await this.#describeChildren(source.realPath, sourceSegments, sourceRoot)) {
      const { name } = child.entry
      const childTargetPath = join(targetPath, name)
      const childTargetSegments = [...targetSegments, name]
      const isDirectory = child.entry.kind === 'directory'
      if (this.#isTargetExcluded(targetRoot, childTargetSegments, childTargetPath, isDirectory)) {
        continue
      }
      await this.#copyEntry(
        { ...child, path: join(source.realPath, name) },
        [...sourceSegments, name],
        sourceRoot,
        childTargetPath,
        childTargetSegments,
        targetRoot,
      )
    }
  }

  /** 写入位置按请求路径或真实路径命中排除规则。 */
  #isTargetExcluded(
    root: SandboxRoot,
    segments: readonly string[],
    realPath: string,
    isDirectory: boolean,
  ): boolean {
    if (root.matcher.isExcluded(segments, isDirectory)) {
      return true
    }
    try {
      this.#checkRealPath(realPath, isDirectory)
    } catch (error) {
      if (error instanceof SandboxError && error.code === 'EXCLUDED') {
        return true
      }
      throw error
    }
    return false
  }

  async #assertNoHiddenContent(entry: ResolvedEntry): Promise<void> {
    if (
      entry.entry.kind === 'directory' &&
      !entry.entry.isSymlink &&
      (await this.#containsHidden(entry.path, entry.segments, this.#getRoot(entry.rootName), true))
    ) {
      throw new SandboxError('CONTAINS_EXCLUDED', `Contains excluded content: ${entry.path}`)
    }
  }

  async #trashItemContainsHidden(
    root: SandboxRoot,
    item: TrashItem,
    slot: TrashSlot,
  ): Promise<boolean> {
    // 回收站里内容的真实路径都在回收站文件夹里，只能按原路径判断。
    return (
      item.entry.kind === 'directory' &&
      !item.entry.isSymlink &&
      (await this.#containsHidden(slot.item, item.segments, root, false))
    )
  }

  /**
   * 文件夹里（含各级子文件夹，不进入符号链接）有没有 list 不会返回的条目。
   *
   * @param segments 文件夹相对 root 的路径段，按 root 的规则检查排除。
   * @param isRealPathChecked 是否同时按真实路径检查条目和符号链接的目标。
   */
  async #containsHidden(
    directoryPath: string,
    segments: readonly string[],
    root: SandboxRoot,
    isRealPathChecked: boolean,
  ): Promise<boolean> {
    for (const dirent of await readdir(directoryPath, { withFileTypes: true })) {
      const path = join(directoryPath, dirent.name)
      const childSegments = [...segments, dirent.name]
      if (dirent.isSymbolicLink()) {
        let target: { readonly realPath: string; readonly isDirectory: boolean } | null = null
        try {
          const realPath = await realpath(path)
          target = { realPath, isDirectory: (await stat(realPath)).isDirectory() }
        } catch (error) {
          if (!isMissing(error)) {
            throw error
          }
        }
        if (
          target === null
            ? root.matcher.isExcluded(childSegments, false)
            : root.matcher.isExcluded(childSegments, target.isDirectory) ||
              (isRealPathChecked && this.#isRealPathHidden(target.realPath, target.isDirectory))
        ) {
          return true
        }
        continue
      }
      const isDirectory = dirent.isDirectory()
      if (
        root.matcher.isExcluded(childSegments, isDirectory) ||
        (isRealPathChecked && this.#isRealPathHidden(path, isDirectory)) ||
        (isDirectory && (await this.#containsHidden(path, childSegments, root, isRealPathChecked)))
      ) {
        return true
      }
    }
    return false
  }

  #isRealPathHidden(realPath: string, isDirectory: boolean): boolean {
    try {
      this.#checkRealPath(realPath, isDirectory)
      return false
    } catch (error) {
      if (error instanceof SandboxError) {
        return true
      }
      throw error
    }
  }

  #getTrashSlot(rootName: string, id: string): TrashSlot {
    const slot = getTrashSlot(this.#getRoot(rootName).realPath, id)
    if (slot === null) {
      throw new SandboxError('NOT_FOUND', `Not in trash: ${rootName}/${id}`)
    }
    return slot
  }

  async #readTrashItem(root: SandboxRoot, id: string): Promise<TrashItem | null> {
    const slot = getTrashSlot(root.realPath, id)
    const info = slot === null ? null : await readTrashInfo(slot)
    if (slot === null || info === null) {
      return null
    }
    let segments: readonly string[]
    try {
      segments = splitRelativePath(info.path)
    } catch (error) {
      if (error instanceof SandboxError) {
        return null
      }
      throw error
    }
    const name = segments.at(-1)
    if (name === undefined) {
      return null
    }
    let linkStats: Stats
    try {
      linkStats = await lstat(slot.item)
    } catch (error) {
      if (isMissing(error)) {
        return null
      }
      throw error
    }
    let stats: Stats | null = linkStats
    if (linkStats.isSymbolicLink()) {
      // 相对路径的链接移进回收站后可能指向别处，这里只用来显示类型。
      stats = await stat(slot.item).catch((error: unknown) => {
        if (isMissing(error)) {
          return null
        }
        throw error
      })
    }
    const kind = stats?.isDirectory() ? 'directory' : stats?.isFile() ? 'file' : 'other'
    return {
      id,
      segments,
      deletedAtMs: info.deletedAtMs,
      entry: {
        name,
        kind,
        isSymlink: linkStats.isSymbolicLink(),
        size: kind === 'other' || stats === null ? 0 : stats.size,
        modifiedAtMs: (stats ?? linkStats).mtimeMs,
      },
    }
  }

  #toWriteError(error: unknown, target: CreateTarget): unknown {
    return getErrorCode(error) === 'EEXIST'
      ? new SandboxError('ALREADY_EXISTS', `Already exists: ${target.realPath}`, { cause: error })
      : error
  }

  #getRoot(rootName: string): SandboxRoot {
    const root = this.#roots.get(rootName)
    if (root === undefined) {
      throw new SandboxError('UNKNOWN_ROOT', `Unknown root: ${rootName}`)
    }
    return root
  }

  /**
   * 检查真实路径在某个根目录内，并按该根目录的规则检查排除。
   *
   * @throws SandboxError EXCLUDED；不在任何根目录内且配置不允许时为 OUTSIDE_ROOT。
   */
  #checkRealPath(realPath: string, isDirectory: boolean): void {
    // 排除规则按离文件最近的根目录判断。
    const owner = this.#findOwner(realPath)
    if (owner === null) {
      if (!this.#isSymlinkOutsideRootAllowed) {
        throw new SandboxError('OUTSIDE_ROOT', `Outside all roots: ${realPath}`)
      }
      return
    }
    const segments = relative(owner.realPath, realPath)
      .split(sep)
      .filter((segment) => segment !== '')
    if (owner.matcher.isExcluded(segments, isDirectory)) {
      throw new SandboxError('EXCLUDED', `Excluded real path: ${realPath}`)
    }
  }

  /** 包含真实路径的根目录；根目录相互嵌套时取最深的一个。不在任何根目录内时返回 null。 */
  #findOwner(realPath: string): SandboxRoot | null {
    let owner: SandboxRoot | null = null
    for (const root of this.#roots.values()) {
      if (
        isWithin(root.realPath, realPath) &&
        (owner === null || isWithin(owner.realPath, root.realPath))
      ) {
        owner = root
      }
    }
    return owner
  }

  async #describeChildren(
    realPath: string,
    segments: readonly string[],
    root: SandboxRoot,
  ): Promise<DescribedEntry[]> {
    const described: DescribedEntry[] = []
    for (const dirent of await readdir(realPath, { withFileTypes: true })) {
      const item = await this.#describe(realPath, segments, root, dirent.name)
      if (item !== null) {
        described.push(item)
      }
    }
    return described
  }

  async #describe(
    directoryRealPath: string,
    directorySegments: readonly string[],
    root: SandboxRoot,
    name: string,
  ): Promise<DescribedEntry | null> {
    const entryPath = join(directoryRealPath, name)
    const segments = [...directorySegments, name]
    let linkStats: Stats
    try {
      linkStats = await lstat(entryPath)
    } catch (error) {
      // 读目录和读条目之间条目被删掉了。
      if (isMissing(error)) {
        return null
      }
      // 读不了属性的条目照常列出，不让整个文件夹列不出来；它的类型和真实路径都不知道，只按请求路径检查排除。
      if (isUnreadableEntry(error)) {
        return root.matcher.isExcluded(segments, false)
          ? null
          : {
              entry: { name, kind: 'other', isSymlink: false, size: 0, modifiedAtMs: 0 },
              realPath: entryPath,
            }
      }
      throw error
    }
    const isSymlink = linkStats.isSymbolicLink()
    let stats = linkStats
    let realPath = entryPath
    if (isSymlink) {
      try {
        realPath = await realpath(entryPath)
        stats = await stat(realPath)
      } catch (error) {
        if (!isMissing(error)) {
          throw error
        }
        // 目标不存在的符号链接：只按请求路径检查排除，作为 other 列出。
        return root.matcher.isExcluded(segments, false)
          ? null
          : {
              entry: { name, kind: 'other', isSymlink, size: 0, modifiedAtMs: linkStats.mtimeMs },
              realPath: entryPath,
            }
      }
    }
    const kind = stats.isDirectory() ? 'directory' : stats.isFile() ? 'file' : 'other'
    const isDirectory = kind === 'directory'
    if (root.matcher.isExcluded(segments, isDirectory)) {
      return null
    }
    try {
      this.#checkRealPath(realPath, isDirectory)
    } catch (error) {
      if (error instanceof SandboxError) {
        return null
      }
      throw error
    }
    return {
      entry: {
        name,
        kind,
        isSymlink,
        size: kind === 'other' ? 0 : stats.size,
        modifiedAtMs: stats.mtimeMs,
      },
      realPath,
    }
  }
}
