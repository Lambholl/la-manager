import { BlockList, isIPv4, isIPv6 } from 'node:net'

const IPV4_MAPPED_PREFIX = '::ffff:'

function normalizeAddress(address: string): string {
  const lower = address.trim().toLowerCase()
  return lower.startsWith(IPV4_MAPPED_PREFIX) && isIPv4(lower.slice(IPV4_MAPPED_PREFIX.length))
    ? lower.slice(IPV4_MAPPED_PREFIX.length)
    : lower
}

/** 按 `server.trustedProxies` 判断请求的客户端 IP。 */
export class ClientIpResolver {
  readonly #trusted = new BlockList()

  /** @param trustedProxies 已经过配置校验的 IP 地址或网段。 */
  constructor(trustedProxies: readonly string[]) {
    for (const entry of trustedProxies) {
      const [address = '', prefix] = entry.split('/')
      const family = isIPv6(address) ? 'ipv6' : 'ipv4'
      if (prefix === undefined) {
        this.#trusted.addAddress(normalizeAddress(address), family)
      } else {
        this.#trusted.addSubnet(normalizeAddress(address), Number(prefix), family)
      }
    }
  }

  /**
   * 求出客户端 IP。直连地址是可信代理时，从 X-Forwarded-For 末尾往前跳过可信代理，取第一个不可信的地址；
   * 否则用直连地址，忽略 X-Forwarded-For。
   *
   * @param remoteAddress 连接的对端地址；经 Unix socket 连接时为 undefined，对端视为可信代理。
   * @returns 取不到地址时返回 `unknown`。
   */
  resolve(remoteAddress: string | undefined, forwardedFor: string | undefined): string {
    let client = remoteAddress === undefined ? undefined : normalizeAddress(remoteAddress)
    if (client !== undefined && !this.#isTrusted(client)) {
      return client
    }
    const hops = (forwardedFor ?? '')
      .split(',')
      .map(normalizeAddress)
      .filter((hop) => hop !== '')
    for (let index = hops.length - 1; index >= 0; index -= 1) {
      const hop = hops[index] ?? ''
      // 格式不对的一项无法判断真伪，当作客户端地址，不再相信更前面的内容。
      if (!isIPv4(hop) && !isIPv6(hop)) {
        return hop
      }
      client = hop
      if (!this.#isTrusted(hop)) {
        return hop
      }
    }
    return client ?? 'unknown'
  }

  /**
   * 连接的对端是否为可信代理。
   *
   * @param remoteAddress 连接的对端地址；经 Unix socket 连接时为 undefined，视为可信代理。
   */
  isTrustedPeer(remoteAddress: string | undefined): boolean {
    return remoteAddress === undefined || this.#isTrusted(normalizeAddress(remoteAddress))
  }

  #isTrusted(address: string): boolean {
    if (isIPv4(address)) {
      return this.#trusted.check(address, 'ipv4')
    }
    return isIPv6(address) && this.#trusted.check(address, 'ipv6')
  }
}

/** 限流计数用的来源标识：IPv4 为地址本身，IPv6 为所在的 /64 网段（用户通常能随意更换同一 /64 里的地址）。 */
export function toRateLimitKey(ip: string): string {
  if (!isIPv6(ip)) {
    return ip
  }
  const [head = '', tail = ''] = ip.split('::')
  const headGroups = head === '' ? [] : head.split(':')
  const tailGroups = tail === '' ? [] : tail.split(':')
  const groups = ip.includes('::')
    ? [
        ...headGroups,
        ...Array<string>(8 - headGroups.length - tailGroups.length).fill('0'),
        ...tailGroups,
      ]
    : headGroups
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')}::/64`
}
