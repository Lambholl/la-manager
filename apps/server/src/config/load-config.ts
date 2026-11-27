import { readFile } from 'node:fs/promises'
import { parse } from 'smol-toml'
import { z } from 'zod'
import { configSchema } from './schema.ts'
import type { Config } from './schema.ts'

/** 未设置 `LA_MANAGER_CONFIG` 时读取的配置文件。 */
export const DEFAULT_CONFIG_PATH = '/etc/la-manager/config.toml'

/** 配置文件读不到、不是合法 TOML 或不符合配置结构。 */
export class ConfigError extends Error {
  override name = 'ConfigError'
}

/**
 * 读取并校验配置文件，缺省的项补上默认值。
 *
 * @param path 配置文件路径。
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
  return result.data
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
