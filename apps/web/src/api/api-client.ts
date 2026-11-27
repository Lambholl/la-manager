import { CSRF_HEADER, errorResponseSchema } from '@la-manager/shared'
import type { ErrorCode } from '@la-manager/shared'
import type { z } from 'zod'

/**
 * 接口请求失败。status 为 null 表示没有收到响应（网络中断、服务器没有运行）；
 * code 为 null 表示响应体不是约定的错误格式，或成功响应不符合 schema。
 */
export class ApiError extends Error {
  readonly status: number | null
  readonly code: ErrorCode | null
  /** 只在 LOGIN_RATE_LIMITED 和 RATE_LIMITED 时有值。 */
  readonly retryAfterSeconds: number | undefined

  constructor(status: number | null, code: ErrorCode | null, retryAfterSeconds?: number) {
    super(`API request failed: ${status ?? 'no response'} ${code ?? ''}`.trim())
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}

/** 请求的可选参数。 */
export interface RequestOptions {
  /** 查询参数；数组值写成同名的多个参数。 */
  query?: Readonly<Record<string, string | readonly string[]>> | undefined
  /** 以 JSON 发送的请求体。 */
  body?: unknown
  signal?: AbortSignal | undefined
}

const SAFE_METHODS = new Set(['GET', 'HEAD'])

/** 访问后端 `/api/` 接口的客户端：写请求带 CSRF token，失败时抛 ApiError。 */
export class ApiClient {
  #csrfToken: string | null = null
  #accessDeniedListener: (() => void) | null = null

  /** 设置写请求携带的 CSRF token；访客为 null。 */
  setCsrfToken(token: string | null): void {
    this.#csrfToken = token
  }

  /**
   * 设置管理员身份的请求得到 401 UNAUTHORIZED 或 404 NOT_FOUND 时调用的函数。
   * 会话过期或密码已修改后，后端按访客处理：写操作返回 401，私有根目录返回 404。传 null 取消。
   */
  setAccessDeniedListener(listener: (() => void) | null): void {
    this.#accessDeniedListener = listener
  }

  /**
   * 发送请求，按 schema 校验并返回响应体。
   *
   * @throws ApiError 没有收到响应、响应状态不是 2xx，或响应体不符合 schema。
   * @throws DOMException options.signal 中止时以 AbortError 拒绝。
   */
  async requestJson<T>(
    method: string,
    path: string,
    schema: z.ZodType<T>,
    options: RequestOptions = {},
  ): Promise<T> {
    const response = await this.#send(method, path, options)
    const parsed = schema.safeParse(await response.json().catch(() => undefined))
    if (!parsed.success) {
      throw new ApiError(response.status, null)
    }
    return parsed.data
  }

  /**
   * 发送不需要读取响应体的请求，如返回 204 的接口。
   *
   * @throws ApiError 没有收到响应，或响应状态不是 2xx。
   * @throws DOMException options.signal 中止时以 AbortError 拒绝。
   */
  async requestEmpty(method: string, path: string, options: RequestOptions = {}): Promise<void> {
    await this.#send(method, path, options)
  }

  async #send(method: string, path: string, options: RequestOptions): Promise<Response> {
    const headers = new Headers()
    if (options.body !== undefined) {
      headers.set('content-type', 'application/json')
    }
    if (this.#csrfToken !== null && !SAFE_METHODS.has(method)) {
      headers.set(CSRF_HEADER, this.#csrfToken)
    }
    let response: Response
    try {
      response = await fetch(buildUrl(path, options.query), {
        method,
        headers,
        body: options.body === undefined ? null : JSON.stringify(options.body),
        signal: options.signal ?? null,
      })
    } catch (error) {
      if (options.signal?.aborted === true) {
        throw error
      }
      throw new ApiError(null, null)
    }
    if (response.ok) {
      return response
    }
    const parsed = errorResponseSchema.safeParse(await response.json().catch(() => undefined))
    const error = parsed.success
      ? new ApiError(response.status, parsed.data.code, parsed.data.retryAfterSeconds)
      : new ApiError(response.status, null)
    if ((error.code === 'UNAUTHORIZED' || error.code === 'NOT_FOUND') && this.#csrfToken !== null) {
      this.#accessDeniedListener?.()
    }
    throw error
  }
}

function buildUrl(path: string, query: RequestOptions['query']): string {
  if (query === undefined) {
    return path
  }
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    for (const item of typeof value === 'string' ? [value] : value) {
      params.append(key, item)
    }
  }
  const search = params.toString()
  return search === '' ? path : `${path}?${search}`
}
