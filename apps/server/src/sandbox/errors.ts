/**
 * 路径沙箱拒绝访问的原因。
 *
 * INVALID_PATH：相对路径写法不合法；UNKNOWN_ROOT：没有这个根目录；NOT_FOUND：路径不存在；
 * NOT_A_DIRECTORY：要求是文件夹的位置不是文件夹；EXCLUDED：命中排除规则；
 * OUTSIDE_ROOT：经符号链接解析后落在所有根目录之外，且配置不允许。
 */
export type SandboxErrorCode =
  'INVALID_PATH' | 'UNKNOWN_ROOT' | 'NOT_FOUND' | 'NOT_A_DIRECTORY' | 'EXCLUDED' | 'OUTSIDE_ROOT'

/** 路径沙箱拒绝了一次访问。 */
export class SandboxError extends Error {
  override name = 'SandboxError'

  /** 拒绝的原因。 */
  readonly code: SandboxErrorCode

  /**
   * @param code 拒绝的原因。
   * @param message 给日志看的说明，不返回给客户端。
   */
  constructor(code: SandboxErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.code = code
  }
}
