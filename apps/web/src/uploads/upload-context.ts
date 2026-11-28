import { createContext, use } from 'react'
import type { UploadQueue } from './upload-queue.ts'

/** 整个应用共用的上传队列，切换页面时上传继续进行。 */
export const uploadQueueContext = createContext<UploadQueue | null>(null)

/**
 * 取上传队列。
 *
 * @throws Error 组件不在 uploadQueueContext 之内时抛出。
 */
export function useUploadQueue(): UploadQueue {
  const queue = use(uploadQueueContext)
  if (queue === null) {
    throw new Error('useUploadQueue must be used inside uploadQueueContext')
  }
  return queue
}
