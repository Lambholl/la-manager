import { toRateLimitKey } from './auth/client-ip.ts'

/** 请求能否执行；不能时 retryAfterMs 为还要等多久。 */
export type RequestCheck =
  { readonly isAllowed: true } | { readonly isAllowed: false; readonly retryAfterMs: number }

/** 按来源限制请求次数：任意 windowMs 时间内最多 limit 次。计数在内存里，进程重启后清零。 */
export class RequestLimiter {
  readonly #limit: number
  readonly #windowMs: number
  readonly #requestsAtMs = new Map<string, number[]>()

  constructor(limit: number, windowMs: number) {
    this.#limit = limit
    this.#windowMs = windowMs
  }

  /** 来自这个 IP 的请求现在能否执行；能执行时计入一次。 */
  take(ip: string, nowMs: number): RequestCheck {
    const windowStart = nowMs - this.#windowMs
    for (const [key, times] of this.#requestsAtMs) {
      if ((times.at(-1) ?? 0) <= windowStart) {
        this.#requestsAtMs.delete(key)
      }
    }
    const key = toRateLimitKey(ip)
    const times = (this.#requestsAtMs.get(key) ?? []).filter((time) => time > windowStart)
    const oldest = times[0]
    if (times.length >= this.#limit && oldest !== undefined) {
      this.#requestsAtMs.set(key, times)
      return { isAllowed: false, retryAfterMs: oldest + this.#windowMs - nowMs }
    }
    times.push(nowMs)
    this.#requestsAtMs.set(key, times)
    return { isAllowed: true }
  }
}
