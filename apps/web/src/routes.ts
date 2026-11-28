/** 登录页的地址。 */
export const LOGIN_PATH = '/login'
/** 设置页的地址。 */
export const SETTINGS_PATH = '/settings'
/** 浏览页地址的前缀，后面接根目录名和文件夹路径。 */
export const BROWSE_PREFIX = '/browse/'
/** 登录后要回到的地址所在的查询参数。 */
const NEXT_PARAM = 'next'
/** 浏览页地址里搜索关键词所在的查询参数。 */
const SEARCH_PARAM = 'q'

/** 浏览页地址里的根目录名和文件夹路径。 */
export interface BrowseTarget {
  rootName: string
  /** 相对根目录的路径，按层拆开；根目录本身为空数组。 */
  segments: readonly string[]
}

/** 浏览指定文件夹的页面地址，各段分别编码；query 不为空时是在这个文件夹及子文件夹里搜索的地址。 */
export function getBrowsePath(
  rootName: string,
  segments: readonly string[] = [],
  query = '',
): string {
  const path = BROWSE_PREFIX + [rootName, ...segments].map(encodeURIComponent).join('/')
  return query === ''
    ? path
    : `${path}?${new URLSearchParams({ [SEARCH_PARAM]: query }).toString()}`
}

/** 浏览页地址的查询字符串里的搜索关键词，去掉首尾空白；不是搜索的地址时为空字符串。 */
export function getSearchQuery(search: string): string {
  return (new URLSearchParams(search).get(SEARCH_PARAM) ?? '').trim()
}

/**
 * 从未解码的 `location.pathname` 解析浏览页地址。
 *
 * @returns 不是浏览页地址，或某一段的编码不合法时返回 null。
 */
export function parseBrowsePath(pathname: string): BrowseTarget | null {
  if (!pathname.startsWith(BROWSE_PREFIX)) {
    return null
  }
  // 逐段解码：整体解码后，名称里编码过的 `/`、`%` 就分不清了。
  const encoded = pathname
    .slice(BROWSE_PREFIX.length)
    .split('/')
    .filter((segment) => segment !== '')
  try {
    const [rootName, ...segments] = encoded.map(decodeURIComponent)
    return rootName === undefined ? null : { rootName, segments }
  } catch {
    return null
  }
}

/** 登录页的地址，登录后回到 nextPath。 */
export function getLoginPath(nextPath: string): string {
  return nextPath === '/'
    ? LOGIN_PATH
    : `${LOGIN_PATH}?${new URLSearchParams({ [NEXT_PARAM]: nextPath }).toString()}`
}

/**
 * 从登录页地址的查询字符串取登录后要回到的地址。
 *
 * @returns 没有指定，或者不是本站以 `/` 开头的路径时返回 `/`。
 */
export function getNextPath(search: string): string {
  const next = new URLSearchParams(search).get(NEXT_PARAM)
  // `//host` 和 `/\host` 会被浏览器当成其他网站的地址。
  return next !== null && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
    ? next
    : '/'
}
