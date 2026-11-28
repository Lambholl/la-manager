import type { ConflictPolicy, StartUploadResponse, UploadChunkResponse } from '@la-manager/shared'
import { ApiError } from '../api/api-client.ts'
import type { ApiClient } from '../api/api-client.ts'
import type { EntryLocation } from '../api/file-operations.ts'
import { cancelUpload, sendUploadChunk, startUpload } from '../api/transfers.ts'
import type { ConflictResolution } from '../files/ConflictDialog.tsx'
import type { UploadItem } from '../transfers/UploadPanel.tsx'

/** 队列里一个文件的状态；失败时 error 为原因，由显示的一方转成文字。 */
export type QueuedUpload = Omit<UploadItem, 'errorMessage'> & { error?: unknown }

/** 要上传的一个文件。 */
export interface UploadSource {
  file: File
  /** 相对上传目标文件夹的路径，段之间用 `/` 分隔；上传文件夹时含子文件夹。 */
  name: string
}

/** 询问同名文件怎么处理的结果。 */
export interface ConflictAnswer {
  resolution: ConflictResolution
  /** 为 true 时同一次上传里其余同名文件也按 resolution 处理，不再询问。 */
  isAppliedToRemaining: boolean
}

/** 等待用户回答的同名询问。 */
export interface PendingConflict {
  /** 每次询问不同。 */
  key: number
  /** 文件相对上传目标文件夹的路径。 */
  name: string
  /** 同一次上传里是否还有没处理完的其他文件。 */
  hasRemaining: boolean
}

/** 上传队列的当前状态。 */
export interface UploadQueueSnapshot {
  /** 各文件的状态，按加入顺序。 */
  items: readonly QueuedUpload[]
  /** 没有等待回答的询问时为 null。 */
  conflict: PendingConflict | null
}

interface Batch {
  folder: EntryLocation
  /** 选了“其余也这样处理”之后的处理方式。 */
  resolution: ConflictResolution | null
  unsettledCount: number
}

interface Task {
  id: string
  source: UploadSource
  batch: Batch
  controller: AbortController
}

// 同时上传的文件数。小文件多时并行能省掉每个文件开始和结束时的往返等待。
const MAX_PARALLEL_UPLOADS = 3
// 后端还在写入上一块时（UPLOAD_BUSY）等这么久再重发，最多重发 UPLOAD_BUSY_RETRY_LIMIT 次。
const UPLOAD_BUSY_RETRY_MS = 1000
const UPLOAD_BUSY_RETRY_LIMIT = 5
// 进度变化最多每隔这么久通知一次，避免每个进度事件都重新渲染上传面板。
const PROGRESS_NOTIFY_INTERVAL_MS = 200

function wait(durationMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, durationMs)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new DOMException('The wait was aborted.', 'AbortError'))
      },
      { once: true },
    )
  })
}

/**
 * 上传队列：按加入顺序上传文件，同时上传的文件数有上限，每个文件分块发送。
 * 目标位置已有同名文件时在快照里给出询问，一次只问一个，用 resolveConflict 回答。
 * 可以用 subscribe 和 getSnapshot 交给 React 的 useSyncExternalStore 读取状态。
 */
export class UploadQueue {
  readonly #client: ApiClient
  #items: readonly QueuedUpload[] = []
  #conflict: PendingConflict | null = null
  #conflictTask: Task | null = null
  #answerConflict: ((answer: ConflictAnswer) => void) | null = null
  #snapshot: UploadQueueSnapshot = { items: [], conflict: null }
  readonly #tasks = new Map<string, Task>()
  readonly #waiting: Task[] = []
  readonly #listeners = new Set<() => void>()
  readonly #batchListeners = new Set<(folder: EntryLocation) => void>()
  #runningCount = 0
  #nextId = 0
  #conflictTurn: Promise<unknown> = Promise.resolve()
  #lastProgressNotifyMs = 0

  constructor(client: ApiClient) {
    this.#client = client
  }

  /** 注册状态变化时调用的函数，返回取消注册的函数。 */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  /** 当前状态；状态不变时返回同一个对象。 */
  readonly getSnapshot = (): UploadQueueSnapshot => this.#snapshot

  /**
   * 注册一次 enqueue 的全部文件都结束（完成、跳过、失败或取消）时调用的函数，参数为那次的目标文件夹。
   * 返回取消注册的函数。
   */
  subscribeBatchFinished(listener: (folder: EntryLocation) => void): () => void {
    this.#batchListeners.add(listener)
    return () => this.#batchListeners.delete(listener)
  }

  /** 把 sources 加入队列，上传到 folder 里。sources 为空时什么也不做。 */
  enqueue(folder: EntryLocation, sources: readonly UploadSource[]): void {
    if (sources.length === 0) {
      return
    }
    const batch: Batch = { folder, resolution: null, unsettledCount: sources.length }
    const added: QueuedUpload[] = []
    for (const source of sources) {
      const id = String(this.#nextId++)
      const task: Task = { id, source, batch, controller: new AbortController() }
      this.#tasks.set(id, task)
      this.#waiting.push(task)
      added.push({
        id,
        name: source.name,
        status: 'queued',
        sentBytes: 0,
        totalBytes: source.file.size,
      })
    }
    this.#items = [...this.#items, ...added]
    this.#notify()
    this.#startWaiting()
  }

  /** 回答当前的同名询问；没有询问时什么也不做。 */
  resolveConflict(answer: ConflictAnswer): void {
    const answerConflict = this.#answerConflict
    this.#conflict = null
    this.#conflictTask = null
    this.#answerConflict = null
    this.#notify()
    answerConflict?.(answer)
  }

  /**
   * 取消一个等待中或上传中的文件；已收到的内容由后端删除，正在询问的同名问题按跳过处理。
   * 其他状态的文件不受影响。
   */
  cancel(id: string): void {
    const task = this.#tasks.get(id)
    if (task === undefined) {
      return
    }
    const index = this.#waiting.indexOf(task)
    if (index !== -1) {
      this.#waiting.splice(index, 1)
      this.#settle(task, { status: 'canceled' })
      return
    }
    task.controller.abort()
    if (this.#conflictTask === task) {
      this.resolveConflict({ resolution: 'skip', isAppliedToRemaining: false })
    }
  }

  /** 取消全部等待中和上传中的文件。 */
  cancelAll(): void {
    for (const id of [...this.#tasks.keys()]) {
      this.cancel(id)
    }
  }

  /** 从列表里去掉已经结束的文件。 */
  clearFinished(): void {
    this.#items = this.#items.filter((item) => this.#tasks.has(item.id))
    this.#notify()
  }

  #notify(): void {
    this.#snapshot = { items: this.#items, conflict: this.#conflict }
    for (const listener of this.#listeners) {
      listener()
    }
  }

  #update(id: string, patch: Partial<QueuedUpload>): void {
    this.#items = this.#items.map((item) => (item.id === id ? { ...item, ...patch } : item))
  }

  #settle(task: Task, patch: Partial<QueuedUpload>): void {
    this.#tasks.delete(task.id)
    this.#update(task.id, patch)
    this.#notify()
    task.batch.unsettledCount -= 1
    if (task.batch.unsettledCount === 0) {
      for (const listener of this.#batchListeners) {
        listener(task.batch.folder)
      }
    }
  }

  #startWaiting(): void {
    while (this.#runningCount < MAX_PARALLEL_UPLOADS) {
      const task = this.#waiting.shift()
      if (task === undefined) {
        return
      }
      this.#runningCount += 1
      this.#update(task.id, { status: 'uploading' })
      this.#notify()
      this.#run(task)
        .then(
          (isUploaded) =>
            this.#settle(task, isUploaded ? { status: 'done' } : { status: 'skipped' }),
          (error: unknown) => {
            if (task.controller.signal.aborted) {
              this.#settle(task, { status: 'canceled' })
            } else {
              this.#settle(task, { status: 'failed', error })
            }
          },
        )
        .finally(() => {
          this.#runningCount -= 1
          this.#startWaiting()
        })
    }
  }

  /** 上传一个文件。跳过时返回 false；取消时以 AbortError 拒绝。 */
  async #run(task: Task): Promise<boolean> {
    const client = this.#client
    const { source, batch } = task
    const { signal } = task.controller
    const initialPolicy: ConflictPolicy =
      batch.resolution === null || batch.resolution === 'skip' ? 'fail' : batch.resolution
    let started: StartUploadResponse
    try {
      started = await startUpload(
        client,
        batch.folder,
        source.name,
        source.file.size,
        initialPolicy,
        signal,
      )
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'ALREADY_EXISTS')) {
        throw error
      }
      const resolution = await this.#resolveConflict(task)
      signal.throwIfAborted()
      if (resolution === 'skip') {
        return false
      }
      started = await startUpload(
        client,
        batch.folder,
        source.name,
        source.file.size,
        resolution,
        signal,
      )
    }
    try {
      await this.#sendChunks(task, started.id, started.chunkSizeBytes)
    } catch (error) {
      if (signal.aborted) {
        // 后端已经结束或丢弃了这次上传时返回 404，这时没有内容要删。
        cancelUpload(client, started.id).catch(() => undefined)
      }
      throw error
    }
    return true
  }

  async #resolveConflict(task: Task): Promise<ConflictResolution> {
    // 并行上传的文件可能同时遇到同名，询问排队进行，前一个选了“其余也这样处理”时后面的不再询问。
    const turn = this.#conflictTurn.then(async (): Promise<ConflictResolution> => {
      const { batch } = task
      if (task.controller.signal.aborted) {
        return 'skip'
      }
      if (batch.resolution !== null) {
        return batch.resolution
      }
      const answer = await new Promise<ConflictAnswer>((resolve) => {
        this.#conflict = {
          key: Date.now(),
          name: task.source.name,
          hasRemaining: batch.unsettledCount > 1,
        }
        this.#conflictTask = task
        this.#answerConflict = resolve
        this.#notify()
      })
      if (answer.isAppliedToRemaining) {
        batch.resolution = answer.resolution
      }
      return answer.resolution
    })
    this.#conflictTurn = turn.catch(() => undefined)
    return turn
  }

  async #sendChunks(task: Task, uploadId: string, chunkSizeBytes: number): Promise<void> {
    const { file } = task.source
    const { signal } = task.controller
    let offset = 0
    let busyRetryCount = 0
    // 空文件也要发送一次空内容，后端收齐全部字节后才放到目标位置。
    for (;;) {
      const chunk = file.slice(offset, offset + chunkSizeBytes)
      const chunkOffset = offset
      let response: UploadChunkResponse
      try {
        response = await sendUploadChunk(
          this.#client,
          uploadId,
          chunkOffset,
          chunk,
          (sentBytes) => this.#reportProgress(task.id, chunkOffset + sentBytes),
          signal,
        )
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'UPLOAD_BUSY' &&
          busyRetryCount < UPLOAD_BUSY_RETRY_LIMIT
        ) {
          busyRetryCount += 1
          await wait(UPLOAD_BUSY_RETRY_MS, signal)
          continue
        }
        throw error
      }
      busyRetryCount = 0
      offset = response.receivedBytes
      this.#update(task.id, { sentBytes: offset })
      this.#notify()
      if (response.uploaded !== undefined) {
        return
      }
    }
  }

  #reportProgress(id: string, sentBytes: number): void {
    this.#update(id, { sentBytes })
    const nowMs = Date.now()
    if (nowMs - this.#lastProgressNotifyMs >= PROGRESS_NOTIFY_INTERVAL_MS) {
      this.#lastProgressNotifyMs = nowMs
      this.#notify()
    }
  }
}
