/** 与操作系统相关的取值。只含值和纯函数，不访问文件系统。 */
export interface Platform {
  /** 没有用 `-c` 或 `LA_MANAGER_CONFIG` 指定时读取的配置文件，绝对路径。 */
  readonly defaultConfigPath: string
  /** 没有用 `LA_MANAGER_WEB_DIR` 指定时读取的前端构建产物目录，绝对路径。 */
  readonly defaultWebDirectory: string
  /** 收到后正常关闭服务的信号。 */
  readonly shutdownSignals: readonly NodeJS.Signals[]
  /** `server.listen` 能否写 `unix:` 地址。 */
  readonly canListenOnUnixSocket: boolean
  /** 启动失败且标准输入是终端时，是否在退出前等待用户按回车，让报错留在控制台窗口里。 */
  readonly shouldPauseOnStartupError: boolean
  /** `open` 是否支持 `O_NOFOLLOW` 和 `O_NONBLOCK`。 */
  readonly hasNoFollowFlag: boolean
  /** 文件系统是否会给条目生成含 `~` 的 8.3 短名，短名和原名指向同一个条目。 */
  readonly hasShortNameAliases: boolean
  /**
   * 判断一个路径段在这个系统上能否作为条目名称。空字符串、`.`、`..`、`/` 和空字节由调用方另行检查。
   */
  isEntryNameAllowed(name: string): boolean
  /** 两个条目名称在这个系统的文件系统上是否指同一个名字。 */
  areNamesEqual(first: string, second: string): boolean
}
