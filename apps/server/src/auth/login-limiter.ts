import { toRateLimitKey } from './client-ip.ts'

/** 同一来源连续失败这么多次以内不用等待。 */
export const FREE_FAILURES_PER_SOURCE = 5
/** 超出 FREE_FAILURES_PER_SOURCE 后的第一次等待时间，之后每失败一次翻倍。 */
export const BASE_DELAY_MS = 1000
/** 同一来源的等待时间上限。 */
export const MAX_DELAY_MS = 15 * 60 * 1000
/** 全局失败计数的时间窗口。 */
export const GLOBAL_WINDOW_MS = 10 * 60 * 1000
/** GLOBAL_WINDOW_MS 内所有来源的失败次数达到这个数后，所有登录都要等到窗口里最早的失败过期。 */
export const GLOBAL_FAILURE_LIMIT = 100
// 来源超过这么久没有失败就忘掉它，计数从零开始。
const RECORD_TTL_MS = 24 * 60 * 60 * 1000

interface SourceRecord {
  failureCount: number
  lastFailureAtMs: number
}

/** 登录是否允许；不允许时 retryAfterMs 为还要等多久。 */
export type LoginCheck =
  { readonly isAllowed: true } | { readonly isAllowed: false; readonly retryAfterMs: number }

/** 在内存里按来源和全局统计登录失败，决定下一次登录要不要等。 */
export class LoginLimiter {
  readonly #sources = new Map<string, SourceRecord>()
  #globalFailuresAtMs: number[] = []

  /** 判断来自这个 IP 的登录现在能否尝试。 */
  check(ip: string, nowMs: number): LoginCheck {
    this.#globalFailuresAtMs = this.#globalFailuresAtMs.filter(
      (time) => time > nowMs - GLOBAL_WINDOW_MS,
    )
    let retryAfterMs = 0
    const oldest = this.#globalFailuresAtMs[0]
    if (this.#globalFailuresAtMs.length >= GLOBAL_FAILURE_LIMIT && oldest !== undefined) {
      retryAfterMs = oldest + GLOBAL_WINDOW_MS - nowMs
    }
    const record = this.#sources.get(toRateLimitKey(ip))
    if (record !== undefined && record.failureCount >= FREE_FAILURES_PER_SOURCE) {
      const delay = Math.min(
        BASE_DELAY_MS * 2 ** (record.failureCount - FREE_FAILURES_PER_SOURCE),
        MAX_DELAY_MS,
      )
      retryAfterMs = Math.max(retryAfterMs, record.lastFailureAtMs + delay - nowMs)
    }
    return retryAfterMs > 0 ? { isAllowed: false, retryAfterMs } : { isAllowed: true }
  }

  /** 记一次失败。 */
  recordFailure(ip: string, nowMs: number): void {
    for (const [key, record] of this.#sources) {
      if (record.lastFailureAtMs <= nowMs - RECORD_TTL_MS) {
        this.#sources.delete(key)
      }
    }
    const key = toRateLimitKey(ip)
    const record = this.#sources.get(key)
    this.#sources.set(key, {
      failureCount: (record?.failureCount ?? 0) + 1,
      lastFailureAtMs: nowMs,
    })
    this.#globalFailuresAtMs.push(nowMs)
  }

  /** 登录成功后清除这个来源的失败计数；全局计数不变。 */
  recordSuccess(ip: string): void {
    this.#sources.delete(toRateLimitKey(ip))
  }
}
