/**
 * 路径沙箱拒绝访问或写入的原因。
 *
 * INVALID_PATH：相对路径写法不合法；INVALID_NAME：某个名称不能用作服务所在系统上的条目名称；UNKNOWN_ROOT：没有这个根目录；NOT_FOUND：路径不存在；
 * NOT_A_DIRECTORY：要求是文件夹的位置不是文件夹；NOT_A_FILE：要求是普通文件的位置不是普通文件；
 * EXCLUDED：命中排除规则；OUTSIDE_ROOT：经符号链接解析后落在所有根目录之外，且配置不允许；
 * TARGET_EXCLUDED：新建或写入的目标命中排除规则；ALREADY_EXISTS：目标位置已有条目；
 * CROSS_DEVICE：移动、移入回收站或上传时源和目标不在同一个文件系统；TARGET_INSIDE_SOURCE：把文件夹移动或复制到它自己里面；
 * SOURCE_INSIDE_TARGET：要覆盖的条目就是源条目或包含源条目；CONTAINS_EXCLUDED：要删除的文件夹里有被排除的内容；
 * TOO_LARGE：文件超过读取上限，或写入的内容超过上限；SYMLINK_NOT_PERMITTED：服务进程不能在目标位置创建符号链接。
 */
export type SandboxErrorCode =
  | 'INVALID_PATH'
  | 'INVALID_NAME'
  | 'UNKNOWN_ROOT'
  | 'NOT_FOUND'
  | 'NOT_A_DIRECTORY'
  | 'NOT_A_FILE'
  | 'EXCLUDED'
  | 'OUTSIDE_ROOT'
  | 'TARGET_EXCLUDED'
  | 'ALREADY_EXISTS'
  | 'CROSS_DEVICE'
  | 'TARGET_INSIDE_SOURCE'
  | 'SOURCE_INSIDE_TARGET'
  | 'CONTAINS_EXCLUDED'
  | 'TOO_LARGE'
  | 'SYMLINK_NOT_PERMITTED'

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
