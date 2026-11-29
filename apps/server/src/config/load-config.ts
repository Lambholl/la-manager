import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { parse } from 'smol-toml'
import { z } from 'zod'
import { configSchema } from './schema.ts'
import type { Config } from './schema.ts'

/** 配置文件读不到、不是合法 TOML 或不符合配置结构。 */
export class ConfigError extends Error {
  override name = 'ConfigError'
}

/**
 * 读取并校验配置文件，缺省的项补上默认值。`server.dataDir` 和 `roots[].path` 写成相对路径时，
 * 按配置文件所在目录换算成绝对路径。
 *
 * @param path 配置文件的绝对路径。
 * @throws ConfigError 文件读不到、TOML 语法错误或内容不符合配置结构时抛出，message 里写明文件和出错的键。
 */
export async function loadConfig(path: string): Promise<Config> {
  const text = await readConfigText(path)
  let data: unknown
  try {
    data = parse(text)
  } catch (error) {
    throw new ConfigError(`配置文件 ${path} 不是合法的 TOML`, { cause: error })
  }
  const result = configSchema.safeParse(data)
  if (!result.success) {
    throw new ConfigError(`配置文件 ${path} 有误：\n${z.prettifyError(result.error)}`)
  }
  const config = result.data
  const configDirectory = dirname(path)
  return {
    ...config,
    server: { ...config.server, dataDir: resolve(configDirectory, config.server.dataDir) },
    roots: config.roots.map((root) => ({ ...root, path: resolve(configDirectory, root.path) })),
  }
}

/**
 * 读取配置文件的原始文本。
 *
 * @throws ConfigError 文件读不到时抛出。
 */
export async function readConfigText(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    throw new ConfigError(`无法读取配置文件 ${path}`, { cause: error })
  }
}
