import { isIP } from 'node:net'
import { isAbsolute } from 'node:path'
import { z } from 'zod'

/** 服务监听的地址：Unix socket 或 TCP 地址。 */
export type ListenAddress =
  | { readonly kind: 'socket'; readonly path: string }
  | { readonly kind: 'tcp'; readonly host: string; readonly port: number }

const SOCKET_PREFIX = 'unix:'
// 根目录名出现在 URL 路径里，只允许不需要编码的字符。
const ROOT_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/**
 * 解析 `server.listen` 的写法：`unix:/绝对路径`、`主机:端口` 或 `[IPv6]:端口`。
 *
 * @returns 写法不对时返回 null。
 */
export function parseListenAddress(value: string): ListenAddress | null {
  if (value.startsWith(SOCKET_PREFIX)) {
    const path = value.slice(SOCKET_PREFIX.length)
    return isAbsolute(path) ? { kind: 'socket', path } : null
  }
  const match = /^(?:\[([^\]]+)\]|([^:[\]]+)):(\d{1,5})$/.exec(value)
  const host = match?.[1] ?? match?.[2]
  const port = Number(match?.[3])
  if (host === undefined || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null
  }
  return { kind: 'tcp', host, port }
}

const absolutePath = z.string().refine(isAbsolute, { message: '必须是绝对路径' })

/** 判断 `server.trustedProxies` 的一项是否为 IP 地址或 `地址/前缀长度` 形式的网段。 */
export function isProxyAddress(value: string): boolean {
  const [address = '', prefix, ...rest] = value.split('/')
  const family = isIP(address)
  if (family === 0 || rest.length > 0) {
    return false
  }
  if (prefix === undefined) {
    return true
  }
  const length = Number(prefix)
  return /^\d+$/.test(prefix) && length <= (family === 4 ? 32 : 128)
}

const rootSchema = z.object({
  name: z.string().regex(ROOT_NAME_PATTERN, { message: '只能包含字母、数字、点、下划线和连字符' }),
  path: absolutePath,
  isPublic: z.boolean().default(false),
  exclude: z.array(z.string()).default([]),
})

/** 配置文件的结构，键名与 TOML 文件一致。 */
export const configSchema = z.object({
  server: z.object({
    listen: z.string().transform((value, context) => {
      const address = parseListenAddress(value)
      if (address === null) {
        context.addIssue({
          code: 'custom',
          message: '写成 unix:/绝对路径、主机:端口 或 [IPv6]:端口',
        })
        return z.NEVER
      }
      return address
    }),
    trustedProxies: z
      .array(z.string().refine(isProxyAddress, { message: '写成 IP 地址或 地址/前缀长度' }))
      .default([]),
    publicUrl: z.url().optional(),
    dataDir: absolutePath,
    allowHttpLogin: z.boolean().default(false),
  }),
  auth: z.object({
    username: z.string().min(1, { message: '不能为空' }),
    // 为空表示还没设置密码，此时无法登录。
    passwordHash: z.string().default(''),
  }),
  trash: z.object({ isEnabled: z.boolean().default(true) }).prefault({}),
  visitor: z
    .object({
      allowSearch: z.boolean().default(false),
      allowArchive: z.boolean().default(false),
      allowIndexing: z.boolean().default(false),
    })
    .prefault({}),
  downloadLinks: z.object({ ttlHours: z.number().positive().default(24) }).prefault({}),
  editor: z.object({ maxFileSizeMiB: z.number().positive().default(5) }).prefault({}),
  upload: z
    .object({
      // 不写表示不限。
      maxFileSizeMiB: z.number().positive().optional(),
      chunkSizeMiB: z.number().positive().default(8),
    })
    .prefault({}),
  allowSymlinkOutsideRoot: z.boolean().default(false),
  exclude: z.array(z.string()).default([]),
  roots: z
    .array(rootSchema)
    .min(1)
    .refine((roots) => new Set(roots.map((root) => root.name)).size === roots.length, {
      message: '根目录名不能重复',
    }),
})

/** 校验并补全默认值后的配置。 */
export type Config = z.infer<typeof configSchema>
