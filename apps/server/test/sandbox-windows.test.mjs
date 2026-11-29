import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, parse } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { promisify } from 'node:util'
import { configSchema } from '../src/config/schema.ts'
import { TRASH_DIRECTORY_NAME, UPLOAD_DIRECTORY_NAME } from '../src/sandbox/exclusion.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const run = promisify(execFile)
const WINDOWS_SKIP = process.platform === 'win32' ? false : '只适用于 Windows'

let base = ''
let rootDir = ''

/**
 * 以 rootDir 为唯一根目录 files 创建路径沙箱。
 *
 * @param {string} [rootPath] 根目录路径，默认 rootDir。
 * @returns {Promise<Sandbox>}
 */
function createSandbox(rootPath = rootDir) {
  const config = configSchema.parse({
    server: { listen: '127.0.0.1:18756', dataDir: join(base, 'data') },
    auth: { username: 'admin' },
    roots: [{ name: 'files', path: rootPath }],
  })
  return Sandbox.create(config)
}

/**
 * 断言 promise 以指定错误码的 SandboxError 失败。
 *
 * @param {Promise<unknown>} promise
 * @param {string} code
 */
async function assertSandboxError(promise, code) {
  await assert.rejects(promise, { name: 'SandboxError', code })
}

/**
 * 用 cmd 的 `%~s` 取路径最后一级的 8.3 短名；卷上没有生成短名时返回原名。
 *
 * @param {string} path
 * @returns {Promise<string>}
 */
async function getShortName(path) {
  const { stdout } = await run('cmd', ['/d', '/c', `for %I in ("${path}") do @echo %~sI`], {
    windowsVerbatimArguments: true,
  })
  return basename(stdout.trim())
}

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'la-manager-windows-')))
  rootDir = join(base, 'files')
  await mkdir(join(rootDir, 'docs'), { recursive: true })
  await writeFile(join(rootDir, 'docs', 'a.txt'), 'a')
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('Windows 上的路径沙箱', { skip: WINDOWS_SKIP }, () => {
  test('名称含 Windows 不允许的字符、是设备名或以点、空格结尾时返回 INVALID_NAME', async () => {
    const sandbox = await createSandbox()
    const names = [
      'a:b',
      'a\\b',
      'a?b',
      'a*b',
      'a<b',
      'a|b',
      'a"b',
      'a\tb',
      'CON',
      'nul.txt',
      'COM1',
      'name.',
      'name ',
    ]
    for (const name of names) {
      await assertSandboxError(
        sandbox.resolveCreateTarget('files', 'docs', name, false),
        'INVALID_NAME',
      )
    }
  })

  test('请求路径里用反斜杠穿越或指向备用数据流时返回 INVALID_NAME', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('files', 'docs\\..\\..'), 'INVALID_NAME')
    await assertSandboxError(sandbox.resolve('files', 'docs/a.txt:stream'), 'INVALID_NAME')
  })

  test('改变大小写的回收站和上传目录名同样被排除', async () => {
    await mkdir(join(rootDir, TRASH_DIRECTORY_NAME))
    const sandbox = await createSandbox()
    await assertSandboxError(
      sandbox.resolve('files', TRASH_DIRECTORY_NAME.toUpperCase()),
      'EXCLUDED',
    )
    await assertSandboxError(
      sandbox.resolveCreateTarget('files', '', UPLOAD_DIRECTORY_NAME.toUpperCase(), true),
      'TARGET_EXCLUDED',
    )
  })

  test('经 8.3 短名访问回收站目录时按不存在处理，也不能作为新建位置', async (context) => {
    await mkdir(join(rootDir, TRASH_DIRECTORY_NAME))
    const shortName = await getShortName(join(rootDir, TRASH_DIRECTORY_NAME))
    if (shortName === TRASH_DIRECTORY_NAME) {
      context.skip('临时目录所在的卷没有生成 8.3 短名')
      return
    }
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('files', shortName), 'NOT_FOUND')
    await assertSandboxError(sandbox.resolveEntry('files', shortName), 'NOT_FOUND')
    await assertSandboxError(
      sandbox.resolveCreateTarget('files', '', shortName, true),
      'ALREADY_EXISTS',
    )
  })

  test('只改大小写的改名成功', async () => {
    const sandbox = await createSandbox()
    const source = await sandbox.resolveEntry('files', 'docs/a.txt')
    await sandbox.move(source, await sandbox.resolveCreateTarget('files', 'docs', 'A.txt', false))
    assert.deepEqual(await readdir(join(rootDir, 'docs')), ['A.txt'])
  })

  test('根目录是盘符根时能列出顶层条目', async () => {
    const driveRoot = parse(base).root
    const sandbox = await createSandbox(driveRoot)
    const entries = await sandbox.list(await sandbox.resolveDirectory('files', ''))
    const [firstSegment] = base.slice(driveRoot.length).split('\\')
    assert.ok(entries.some((entry) => entry.name.toLowerCase() === firstSegment.toLowerCase()))
  })

  test('复制指向文件夹的符号链接后，新链接仍指向文件夹', async () => {
    await symlink(join(rootDir, 'docs'), join(rootDir, 'docs-link'), 'dir')
    const sandbox = await createSandbox()
    await sandbox.copy(
      await sandbox.resolveEntry('files', 'docs-link'),
      await sandbox.resolveCreateTarget('files', '', 'copied-link', true),
    )
    assert.ok((await stat(join(rootDir, 'copied-link'))).isDirectory())
  })
})
