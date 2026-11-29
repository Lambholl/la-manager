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
}
