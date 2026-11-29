import type { ConflictPolicy, UploadChunkResponse } from '@la-manager/shared'
import { HttpError } from '../http-error.ts'
import { SandboxError } from '../sandbox/errors.ts'
import { splitRelativePath } from '../sandbox/relative-path.ts'
import type { CreateTarget, Sandbox, UploadFile } from '../sandbox/sandbox.ts'
import { resolveConflictTarget } from './conflicts.ts'
import { ensureDirectories } from './directories.ts'
import { discardEntry } from './discard.ts'

/** 上传超过这么久没有收到内容时被丢弃。 */
export const UPLOAD_IDLE_TIMEOUT_MS = 60 * 60 * 1000

/** UploadManager 的选项。 */
export interface UploadManagerOptions {
  /** 配置的 `trash.isEnabled`，决定覆盖时已有的条目是否移入回收站。 */
  readonly isTrashEnabled: boolean
  /** 单个文件的字节数上限；undefined 表示不限。 */
  readonly maxFileBytes: number | undefined
  /** 每块内容的最大字节数。 */
  readonly chunkBytes: number
  /** 当前时间（Unix 毫秒时间戳）。 */
  readonly clock: () => number
}

/** 开始一次上传的参数。 */
export interface StartUploadOptions {
  readonly rootName: string
  /** 已存在的文件夹，相对根目录。 */
  readonly path: string
  /** 文件相对 path 的路径，可以含子文件夹。 */
  readonly name: string
  readonly size: number
  readonly onConflict: ConflictPolicy
}

interface UploadSession {
  readonly rootName: string
  readonly directorySegments: readonly string[]
  readonly name: string
  readonly size: number
  readonly onConflict: ConflictPolicy
  readonly file: UploadFile
  receivedBytes: number
  isWriting: boolean
  lastActiveMs: number
}

/**
 * 管理进行中的上传。每次上传对应一个文件：内容分块写进临时文件，收齐后按 onConflict 放到目标位置。
 * 进行中的上传只保存在内存里。
 */
export class UploadManager {
  readonly #sandbox: Sandbox
  readonly #options: UploadManagerOptions
  readonly #sessions = new Map<string, UploadSession>()

  constructor(sandbox: Sandbox, options: UploadManagerOptions) {
    this.#sandbox = sandbox
    this.#options = options
  }

  /**
   * 开始上传一个文件：新建 name 里缺少的子文件夹，检查目标位置，并新建临时文件。
   *
   * @returns 这次上传的 id。
   * @throws HttpError 413 FILE_TOO_LARGE：size 超过 maxFileBytes。
   * @throws SandboxError 同 ensureDirectories 和 Sandbox.resolveCreateTarget；name 不是合法的相对路径时为 INVALID_PATH 或 INVALID_NAME（同 splitRelativePath）；
   * onConflict 为 fail 且目标位置已有条目时为 ALREADY_EXISTS；同 Sandbox.createUpload。
   */
  async start(options: StartUploadOptions): Promise<string> {
    await this.discardIdle()
    const { rootName, size, onConflict } = options
    const { maxFileBytes } = this.#options
    if (maxFileBytes !== undefined && size > maxFileBytes) {
      throw new HttpError(413, 'FILE_TOO_LARGE')
    }
    const base = await this.#sandbox.resolveDirectory(rootName, options.path)
    const nameSegments = splitRelativePath(options.name)
    const name = nameSegments.at(-1)
    if (name === undefined) {
      throw new SandboxError('INVALID_PATH', `Empty upload name in ${rootName}/${options.path}`)
    }
    const directorySegments = [...base.segments, ...nameSegments.slice(0, -1)]
    await ensureDirectories(this.#sandbox, rootName, directorySegments)
    const directoryPath = directorySegments.join('/')
    const target = await this.#sandbox.resolveCreateTarget(rootName, directoryPath, name, false)
    if (onConflict === 'fail' && (await this.#sandbox.exists(target))) {
      throw new SandboxError('ALREADY_EXISTS', `Already exists: ${target.realPath}`)
    }
    const file = await this.#sandbox.createUpload(
      await this.#sandbox.resolveDirectory(rootName, directoryPath),
    )
    this.#sessions.set(file.id, {
      rootName,
      directorySegments,
      name,
      size,
      onConflict,
      file,
      receivedBytes: 0,
      isWriting: false,
      lastActiveMs: this.#options.clock(),
    })
    return file.id
  }

  /**
   * 写入一块内容。收齐全部内容后按 onConflict 把文件放到目标位置，这次上传随即结束；放置失败时同样结束并删除临时文件。
   *
   * @param offset 这块内容在文件里的起始字节位置，不能大于已收到的字节数。
   * @returns 放到目标位置后带 uploaded。
   * @throws HttpError 404 NOT_FOUND：没有这次上传，或它已结束、被取消、因闲置被丢弃；
   * 409 UPLOAD_BUSY：上一块还在写入；409 UPLOAD_OFFSET_MISMATCH：offset 大于已收到的字节数。
   * @throws SandboxError TOO_LARGE：这块内容超过 chunkBytes 或超出文件的 size；
   * 放置时同 resolveConflictTarget 和 Sandbox.completeUpload。data 出错时抛出它的错误，已收到的字节数不变。
   */
  async writeChunk(
    id: string,
    offset: number,
    data: AsyncIterable<Uint8Array>,
  ): Promise<UploadChunkResponse> {
    const session = this.#getSession(id)
    if (session.isWriting) {
      throw new HttpError(409, 'UPLOAD_BUSY')
    }
    if (offset > session.receivedBytes) {
      throw new HttpError(409, 'UPLOAD_OFFSET_MISMATCH')
    }
    session.isWriting = true
    try {
      const maxBytes = Math.min(this.#options.chunkBytes, session.size - offset)
      const writtenBytes = await this.#sandbox.writeUpload(session.file, offset, data, maxBytes)
      session.receivedBytes = Math.max(session.receivedBytes, offset + writtenBytes)
    } finally {
      session.isWriting = false
      session.lastActiveMs = this.#options.clock()
    }
    // 写入期间这次上传被取消，临时文件已经删除。
    if (this.#sessions.get(id) !== session) {
      throw new HttpError(404, 'NOT_FOUND')
    }
    const { receivedBytes } = session
    if (receivedBytes < session.size) {
      return { receivedBytes }
    }
    this.#sessions.delete(id)
    let target: CreateTarget
    try {
      target = await resolveConflictTarget(this.#sandbox, {
        rootName: session.rootName,
        directoryPath: session.directorySegments.join('/'),
        name: session.name,
        isDirectory: false,
        onConflict: session.onConflict,
        replace: (existing) =>
          discardEntry(this.#sandbox, existing, {
            isTrashEnabled: this.#options.isTrashEnabled,
            isPermanent: false,
            nowMs: this.#options.clock(),
          }),
      })
      await this.#sandbox.completeUpload(session.file, target)
    } catch (error) {
      await this.#sandbox.discardUpload(session.file)
      throw error
    }
    const path = target.segments.join('/')
    const { entry } = await this.#sandbox.resolveEntry(session.rootName, path)
    return { receivedBytes, uploaded: { path, entry } }
  }

  /**
   * 取消上传并删除临时文件。
   *
   * @throws HttpError 404 NOT_FOUND：同 writeChunk。
   */
  async cancel(id: string): Promise<void> {
    const session = this.#getSession(id)
    this.#sessions.delete(id)
    await this.#sandbox.discardUpload(session.file)
  }

  /** 丢弃超过 UPLOAD_IDLE_TIMEOUT_MS 没有收到内容、也没有在写入的上传，并删除它们的临时文件。 */
  async discardIdle(): Promise<void> {
    const nowMs = this.#options.clock()
    for (const [id, session] of this.#sessions) {
      if (!session.isWriting && nowMs - session.lastActiveMs >= UPLOAD_IDLE_TIMEOUT_MS) {
        this.#sessions.delete(id)
        await this.#sandbox.discardUpload(session.file)
      }
    }
  }

  /** 丢弃全部进行中的上传，并删除它们的临时文件。 */
  async discardAll(): Promise<void> {
    for (const [id, session] of this.#sessions) {
      this.#sessions.delete(id)
      await this.#sandbox.discardUpload(session.file)
    }
  }

  #getSession(id: string): UploadSession {
    const session = this.#sessions.get(id)
    if (session === undefined) {
      throw new HttpError(404, 'NOT_FOUND')
    }
    return session
  }
}
