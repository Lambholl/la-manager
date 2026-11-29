/** 命令行的写法错误；message 是给人看的说明。 */
export class CommandLineError extends Error {
  override name = 'CommandLineError'
}

/** `la-manager [-c <配置文件>] [passwd]` 的解析结果。 */
export interface CommandLine {
  /** `-c` 给出的配置文件路径，原样保留写法；没有给出时为 undefined。 */
  readonly configPath: string | undefined
  /** 子命令；没有给出时为 undefined，表示启动服务。 */
  readonly command: 'passwd' | undefined
}

const COMMANDS: ReadonlySet<string> = new Set(['passwd'])

/**
 * 解析命令行参数。`-c <路径>` 可以写在子命令前后。
 *
 * @param args 去掉可执行文件和脚本路径之后的参数。
 * @throws CommandLineError 选项未知、`-c` 缺少路径或重复、子命令未知或多于一个时抛出。
 */
export function parseCommandLine(args: readonly string[]): CommandLine {
  let configPath: string | undefined
  let command: 'passwd' | undefined
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] as string
    if (arg === '-c') {
      const value = args[index + 1]
      if (value === undefined || value === '') {
        throw new CommandLineError('-c 后面要写配置文件的路径')
      }
      if (configPath !== undefined) {
        throw new CommandLineError('-c 只能写一次')
      }
      configPath = value
      index += 1
    } else if (arg.startsWith('-')) {
      throw new CommandLineError(`未知的选项：${arg}。可用的选项：-c <配置文件>`)
    } else if (command === undefined && COMMANDS.has(arg)) {
      command = arg as 'passwd'
    } else {
      throw new CommandLineError(`未知的子命令：${arg}。可用的子命令：passwd`)
    }
  }
  return { configPath, command }
}
