/** 访问者的身份。admin：已登录的管理员；visitor：未登录的访问者。 */
export type Identity = 'admin' | 'visitor'

/** 路由对应的操作，每个路由声明其中一个。 */
export type Operation =
  /** 列目录、预览、下载单个文件、复制直链。 */
  | 'browse'
  | 'search'
  /** 打包下载。 */
  | 'archive'
  /** 生成批量下载链接。 */
  | 'createDownloadLinks'
  /** 上传、新建、重命名、移动、复制、删除、编辑、解压。 */
  | 'write'
  /** 回收站的查看、还原、彻底删除、清空。 */
  | 'manageTrash'
  /** 作废全部下载链接。 */
  | 'revokeDownloadLinks'
  /** 用签名下载链接下载；是否允许只看链接的签名和有效期。 */
  | 'useDownloadLink'
  /** 登录、登出、查看服务和登录状态。 */
  | 'session'

/** 一个身份执行一项操作时能涉及的根目录。不涉及根目录的操作，all 表示允许。 */
export type RootScope = 'all' | 'public' | 'none'

/** 改变权限矩阵单元格的配置开关，对应配置文件的 `visitor` 表。 */
export interface PermissionSettings {
  readonly allowSearch: boolean
  readonly allowArchive: boolean
}

type Cell = RootScope | ((settings: PermissionSettings) => RootScope)

const PERMISSION_MATRIX: Readonly<Record<Operation, Readonly<Record<Identity, Cell>>>> = {
  browse: { admin: 'all', visitor: 'public' },
  search: { admin: 'all', visitor: (settings) => (settings.allowSearch ? 'public' : 'none') },
  archive: { admin: 'all', visitor: (settings) => (settings.allowArchive ? 'public' : 'none') },
  createDownloadLinks: { admin: 'all', visitor: 'none' },
  write: { admin: 'all', visitor: 'none' },
  manageTrash: { admin: 'all', visitor: 'none' },
  revokeDownloadLinks: { admin: 'all', visitor: 'none' },
  useDownloadLink: { admin: 'all', visitor: 'all' },
  session: { admin: 'all', visitor: 'all' },
}

/** 查权限矩阵：身份执行操作时能涉及哪些根目录。 */
export function getRootScope(
  identity: Identity,
  operation: Operation,
  settings: PermissionSettings,
): RootScope {
  const cell = PERMISSION_MATRIX[operation][identity]
  return typeof cell === 'function' ? cell(settings) : cell
}

/** 身份能否执行这项操作（至少在一个根目录上）。 */
export function isOperationAllowed(
  identity: Identity,
  operation: Operation,
  settings: PermissionSettings,
): boolean {
  return getRootScope(identity, operation, settings) !== 'none'
}

/**
 * 身份能否在指定根目录上执行这项操作。
 *
 * @param isRootPublic 请求的根目录是否公开；路径经符号链接到了别的根目录时，仍按请求的根目录判断。
 */
export function canAccessRoot(
  identity: Identity,
  operation: Operation,
  isRootPublic: boolean,
  settings: PermissionSettings,
): boolean {
  const scope = getRootScope(identity, operation, settings)
  return scope === 'all' || (scope === 'public' && isRootPublic)
}
