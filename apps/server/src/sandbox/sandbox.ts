import { constants } from 'node:fs'
import type { Stats } from 'node:fs'
import { lstat, open, readdir, realpath, stat } from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { Config } from '../config/schema.ts'
import { SandboxError } from './errors.ts'
import { ExclusionMatcher } from './exclusion.ts'
import { assertEntryName, splitRelativePath } from './relative-path.ts'

declare const resolvedBrand: unique symbol
declare const createTargetBrand: unique symbol

interface SandboxRoot {
  readonly name: string
  readonly realPath: string
  readonly isPublic: boolean
  readonly matcher: ExclusionMatcher
}

/** 解析结果所在的根目录；真实路径在所有根目录之外（`allowSymlinkOutsideRoot` 开启）时为 null。 */
export interface RealLocation {
  readonly rootName: string
  readonly isPublic: boolean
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
  /** realPath 所在的根目录，授权时要和请求的根目录一起检查。 */
  readonly realLocation: RealLocation | null
  readonly isDirectory: boolean
}

/** 经路径沙箱检查的新建位置：父文件夹已存在，自身尚未检查是否存在。只能由 Sandbox 创建。 */
export interface CreateTarget {
  readonly [createTargetBrand]: true
  readonly rootName: string
  readonly segments: readonly string[]
  /** 父文件夹的真实路径加上新名称。 */
  readonly realPath: string
  readonly realLocation: RealLocation | null
}

/** 文件夹里的一个条目。 */
export interface DirectoryEntry {
  readonly name: string
  /** 符号链接按目标的类型；FIFO、套接字、设备文件和目标不存在的符号链接为 other。 */
  readonly kind: 'file' | 'directory' | 'other'
  readonly isSymlink: boolean
  /** 字节数；kind 为 other 时为 0。 */
  readonly size: number
  readonly modifiedAtMs: number
  /** 条目真实路径所在的根目录；kind 为 other，或真实路径在所有根目录之外时为 null。 */
  readonly realLocation: RealLocation | null
}

function isWithin(parent: string, child: string): boolean {
  return parent === sep || child === parent || child.startsWith(parent + sep)
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

/**
 * 根目录内所有文件系统访问的入口：把“根目录名 + 相对路径”解析成真实路径，
 * 确认它在根目录内、不命中排除规则，并在解析结果上列目录和打开文件。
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
        isPublic: root.isPublic,
        matcher: new ExclusionMatcher([...config.exclude, ...root.exclude]),
      })
    }
    return new Sandbox(roots, config.allowSymlinkOutsideRoot)
  }

  /**
   * 解析一个已存在的路径。
   *
   * @param path 相对根目录的路径，写法见 splitRelativePath。
   * @throws SandboxError UNKNOWN_ROOT、INVALID_PATH、NOT_FOUND、EXCLUDED、OUTSIDE_ROOT。
   */
  async resolve(rootName: string, path: string): Promise<ResolvedPath> {
    const root = this.#getRoot(rootName)
    const segments = splitRelativePath(path)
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
    const realLocation = this.#locate(realPath, isDirectory)
    return {
      rootName,
      segments,
      realPath,
      realLocation,
      isDirectory,
    } as ResolvedPath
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
   * @throws SandboxError 同 resolveDirectory；名称不合法时为 INVALID_PATH。
   */
  async resolveCreateTarget(
    rootName: string,
    parentPath: string,
    name: string,
    isDirectory: boolean,
  ): Promise<CreateTarget> {
    assertEntryName(name)
    const parent = await this.resolveDirectory(rootName, parentPath)
    const segments: readonly string[] = [...parent.segments, name]
    const root = this.#getRoot(rootName)
    if (root.matcher.isExcluded(segments, isDirectory)) {
      throw new SandboxError('EXCLUDED', `Excluded: ${rootName}/${segments.join('/')}`)
    }
    const realPath = join(parent.realPath, name)
    const realLocation = this.#locate(realPath, isDirectory)
    return { rootName, segments, realPath, realLocation } as CreateTarget
  }

  /**
   * 列出文件夹里能访问的条目：请求路径或真实路径被排除的条目、指向所有根目录之外的符号链接（配置不允许时）不出现在结果里。
   * 结果不排序。
   */
  async list(directory: ResolvedPath): Promise<DirectoryEntry[]> {
    const root = this.#getRoot(directory.rootName)
    const entries: DirectoryEntry[] = []
    for (const dirent of await readdir(directory.realPath, { withFileTypes: true })) {
      const entry = await this.#describe(directory, root, dirent.name)
      if (entry !== null) {
        entries.push(entry)
      }
    }
    return entries
  }

  /**
   * 以只读方式打开解析过的文件。最后一级路径在解析之后被换成符号链接时打开失败。
   *
   * @returns 文件句柄，由调用方关闭。
   */
  async openForRead(file: ResolvedPath): Promise<FileHandle> {
    return open(file.realPath, constants.O_RDONLY | constants.O_NOFOLLOW)
  }

  #getRoot(rootName: string): SandboxRoot {
    const root = this.#roots.get(rootName)
    if (root === undefined) {
      throw new SandboxError('UNKNOWN_ROOT', `Unknown root: ${rootName}`)
    }
    return root
  }

  /**
   * 找出真实路径所在的根目录并按该根目录的规则检查排除。
   *
   * @throws SandboxError EXCLUDED；不在任何根目录内且配置不允许时为 OUTSIDE_ROOT。
   */
  #locate(realPath: string, isDirectory: boolean): RealLocation | null {
    // 根目录可能相互嵌套，取最深的一个，排除规则按离文件最近的根目录判断。
    let owner: SandboxRoot | null = null
    for (const root of this.#roots.values()) {
      if (
        isWithin(root.realPath, realPath) &&
        (owner === null || isWithin(owner.realPath, root.realPath))
      ) {
        owner = root
      }
    }
    if (owner === null) {
      if (!this.#isSymlinkOutsideRootAllowed) {
        throw new SandboxError('OUTSIDE_ROOT', `Outside all roots: ${realPath}`)
      }
      return null
    }
    const segments = relative(owner.realPath, realPath)
      .split(sep)
      .filter((segment) => segment !== '')
    if (owner.matcher.isExcluded(segments, isDirectory)) {
      throw new SandboxError('EXCLUDED', `Excluded real path: ${realPath}`)
    }
    return { rootName: owner.name, isPublic: owner.isPublic }
  }

  async #describe(
    directory: ResolvedPath,
    root: SandboxRoot,
    name: string,
  ): Promise<DirectoryEntry | null> {
    const entryPath = join(directory.realPath, name)
    const segments = [...directory.segments, name]
    const linkStats = await lstat(entryPath)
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
              name,
              kind: 'other',
              isSymlink,
              size: 0,
              modifiedAtMs: linkStats.mtimeMs,
              realLocation: null,
            }
      }
    }
    const kind = stats.isDirectory() ? 'directory' : stats.isFile() ? 'file' : 'other'
    const isDirectory = kind === 'directory'
    if (root.matcher.isExcluded(segments, isDirectory)) {
      return null
    }
    let realLocation: RealLocation | null
    try {
      realLocation = this.#locate(realPath, isDirectory)
    } catch (error) {
      if (error instanceof SandboxError) {
        return null
      }
      throw error
    }
    return {
      name,
      kind,
      isSymlink,
      size: kind === 'other' ? 0 : stats.size,
      modifiedAtMs: stats.mtimeMs,
      realLocation: kind === 'other' ? null : realLocation,
    }
  }
}
