import ignore from 'ignore'

/** 回收站目录名，位于每个根目录的顶层。 */
export const TRASH_DIRECTORY_NAME = '.la-trash'

/** 按 `.gitignore` 语法判断根目录内的路径是否被排除。 */
export class ExclusionMatcher {
  readonly #matcher

  /** @param rules 全局规则和根目录自己的规则，按先后顺序合并。 */
  constructor(rules: readonly string[]) {
    this.#matcher = ignore().add([...rules])
  }

  /**
   * 判断路径是否被排除。父级文件夹被排除时，其中的所有内容都被排除；回收站目录始终被排除，规则里的 `!` 不能取消。
   *
   * @param segments 相对根目录的路径段；为空表示根目录本身，根目录本身不会被排除。
   * @param isDirectory 路径是否为文件夹，决定以 `/` 结尾的规则是否匹配。
   */
  isExcluded(segments: readonly string[], isDirectory: boolean): boolean {
    if (segments.length === 0) {
      return false
    }
    if (segments[0] === TRASH_DIRECTORY_NAME) {
      return true
    }
    const path = segments.join('/')
    return this.#matcher.ignores(isDirectory ? `${path}/` : path)
  }
}
