import { chmod, chown, open, rename, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parse } from 'smol-toml'
import { ConfigError } from './load-config.ts'

const AUTH_HEADER = /^[ \t]*\[auth\][ \t]*(#.*)?$/m
const TABLE_HEADER = /^[ \t]*\[/m
const PASSWORD_HASH_LINE = /^[ \t]*passwordHash[ \t]*=.*$/m

/**
 * 把配置文件文本里 `[auth]` 表的 `passwordHash` 改成新值，其余内容（包括注释）原样保留；没有这一项时插在 `[auth]` 表头之后。
 *
 * @param hash 只含 TOML 基本字符串里不需要转义的字符。
 * @throws ConfigError 文本里没有 `[auth]` 表头，或改完后读不出新的 passwordHash 时抛出。
 */
export function replacePasswordHash(text: string, hash: string): string {
  const header = AUTH_HEADER.exec(text)
  if (header === null) {
    throw new ConfigError('配置文件里没有 [auth] 表')
  }
  const bodyStart = header.index + header[0].length
  const nextTable = TABLE_HEADER.exec(text.slice(bodyStart))
  const bodyEnd = nextTable === null ? text.length : bodyStart + nextTable.index
  const body = text.slice(bodyStart, bodyEnd)
  const line = `passwordHash = "${hash}"`
  const newBody = PASSWORD_HASH_LINE.test(body)
    ? body.replace(PASSWORD_HASH_LINE, line)
    : `\n${line}${body}`
  const result = text.slice(0, bodyStart) + newBody + text.slice(bodyEnd)
  // 配置文件可能用了内联表、多行字符串等写法，行替换未必生效，改完后按 TOML 读一遍确认。
  const parsed = parse(result) as { auth?: { passwordHash?: unknown } }
  if (parsed.auth?.passwordHash !== hash) {
    throw new ConfigError('无法在配置文件里定位 [auth] 表的 passwordHash，请手动检查配置文件')
  }
  return result
}

/**
 * 把新内容写入配置文件：先写同目录下的临时文件再改名替换，保留原文件的权限、属主和属组。
 *
 * @throws Error 读写或改名失败时抛出；失败时原文件不变。
 */
export async function writeConfigText(path: string, text: string): Promise<void> {
  const original = await stat(path)
  const temporaryPath = join(dirname(path), `.config-${process.pid}-${Date.now()}.tmp`)
  const file = await open(temporaryPath, 'wx', 0o600)
  try {
    await file.writeFile(text, 'utf8')
    await file.sync()
    await file.close()
    // passwd 通常以 root 运行，新文件的属主要改回原文件的，服务用户才能继续读取。
    await chown(temporaryPath, original.uid, original.gid)
    await chmod(temporaryPath, original.mode & 0o7777)
    await rename(temporaryPath, path)
  } catch (error) {
    await file.close().catch(() => undefined)
    await rm(temporaryPath, { force: true })
    throw error
  }
}
