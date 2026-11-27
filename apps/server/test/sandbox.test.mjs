import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { configSchema } from '../src/config/schema.ts'
import { TRASH_DIRECTORY_NAME } from '../src/sandbox/exclusion.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

let base = ''
let publicDir = ''
let privateDir = ''
let outsideDir = ''

/**
 * 在临时目录里建两个根目录（public 公开、private 私有）和一个不属于任何根目录的 outside。
 *
 * @param {Record<string, unknown>} [overrides] 覆盖配置的顶层键。
 * @param {{ publicExclude?: string[] }} [options]
 * @returns {Promise<Sandbox>}
 */
function createSandbox(overrides = {}, { publicExclude = [] } = {}) {
  const config = configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(base, 'data') },
    auth: { username: 'admin' },
    roots: [
      { name: 'public', path: publicDir, isPublic: true, exclude: publicExclude },
      { name: 'private', path: privateDir },
    ],
    ...overrides,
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

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'la-manager-sandbox-')))
  publicDir = join(base, 'public')
  privateDir = join(base, 'private')
  outsideDir = join(base, 'outside')
  await mkdir(join(publicDir, 'docs', 'nested'), { recursive: true })
  await mkdir(privateDir)
  await mkdir(outsideDir)
  await writeFile(join(publicDir, 'docs', 'nested', 'a.txt'), 'a')
  await writeFile(join(privateDir, 'secret.txt'), 'secret')
  await writeFile(join(outsideDir, 'system.txt'), 'system')
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('路径解析', () => {
  test('解析根目录内的多级路径', async () => {
    const sandbox = await createSandbox()
    const resolved = await sandbox.resolve('public', '/docs//nested/a.txt')
    assert.equal(resolved.realPath, join(publicDir, 'docs', 'nested', 'a.txt'))
    assert.deepEqual(resolved.segments, ['docs', 'nested', 'a.txt'])
    assert.deepEqual(resolved.realLocation, { rootName: 'public', isPublic: true })
  })

  test('含 .. 或 . 段的路径被拒绝', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(
      sandbox.resolve('public', 'docs/../../private/secret.txt'),
      'INVALID_PATH',
    )
    await assertSandboxError(sandbox.resolve('public', './docs'), 'INVALID_PATH')
  })

  test('含空字节的路径被拒绝', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('public', 'docs\0/a'), 'INVALID_PATH')
  })

  test('百分号编码的 .. 按字面文件名处理', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('public', '%2e%2e/private'), 'NOT_FOUND')
  })

  test('未配置的根目录名返回 UNKNOWN_ROOT', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('missing', ''), 'UNKNOWN_ROOT')
  })

  test('不存在的路径返回 NOT_FOUND', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('public', 'docs/none.txt'), 'NOT_FOUND')
    await assertSandboxError(sandbox.resolve('public', 'docs/nested/a.txt/child'), 'NOT_FOUND')
  })

  test('文件不能当文件夹解析', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(
      sandbox.resolveDirectory('public', 'docs/nested/a.txt'),
      'NOT_A_DIRECTORY',
    )
  })
})

describe('符号链接', () => {
  test('指向另一个根目录的链接报告真实路径所在的根目录', async () => {
    await symlink(privateDir, join(publicDir, 'to-private'))
    const sandbox = await createSandbox()
    const resolved = await sandbox.resolve('public', 'to-private/secret.txt')
    assert.equal(resolved.rootName, 'public')
    assert.deepEqual(resolved.realLocation, { rootName: 'private', isPublic: false })
  })

  test('指向所有根目录之外的链接返回 OUTSIDE_ROOT', async () => {
    await symlink(outsideDir, join(publicDir, 'escape'))
    const sandbox = await createSandbox()
    await assertSandboxError(sandbox.resolve('public', 'escape/system.txt'), 'OUTSIDE_ROOT')
  })

  test('allowSymlinkOutsideRoot 开启时允许指向根目录之外，所在根目录为 null', async () => {
    await symlink(outsideDir, join(publicDir, 'escape'))
    const sandbox = await createSandbox({ allowSymlinkOutsideRoot: true })
    const resolved = await sandbox.resolve('public', 'escape/system.txt')
    assert.equal(resolved.realPath, join(outsideDir, 'system.txt'))
    assert.equal(resolved.realLocation, null)
  })

  test('解析后文件被换成符号链接时 openForRead 失败', async () => {
    const sandbox = await createSandbox()
    const filePath = join(publicDir, 'docs', 'nested', 'a.txt')
    const resolved = await sandbox.resolve('public', 'docs/nested/a.txt')
    await unlink(filePath)
    await symlink(join(outsideDir, 'system.txt'), filePath)
    await assert.rejects(sandbox.openForRead(resolved), { code: 'ELOOP' })
  })

  test('openForRead 读出解析过的文件', async () => {
    const sandbox = await createSandbox()
    const handle = await sandbox.openForRead(await sandbox.resolve('public', 'docs/nested/a.txt'))
    try {
      assert.equal(await handle.readFile('utf8'), 'a')
    } finally {
      await handle.close()
    }
  })
})

describe('排除规则', () => {
  test('命中排除规则的请求路径返回 EXCLUDED，其中的内容同样被排除', async () => {
    const sandbox = await createSandbox({ exclude: ['nested/'] })
    await assertSandboxError(sandbox.resolve('public', 'docs/nested'), 'EXCLUDED')
    await assertSandboxError(sandbox.resolve('public', 'docs/nested/a.txt'), 'EXCLUDED')
  })

  test('经符号链接到达被排除的文件夹时返回 EXCLUDED', async () => {
    await mkdir(join(publicDir, '.git'))
    await writeFile(join(publicDir, '.git', 'config'), '')
    await symlink(join(publicDir, '.git'), join(publicDir, 'repo-meta'))
    const sandbox = await createSandbox({ exclude: ['.git/'] })
    await assertSandboxError(sandbox.resolve('public', 'repo-meta/config'), 'EXCLUDED')
  })

  test('经符号链接到达另一个根目录时按目标根目录的规则排除', async () => {
    await mkdir(join(privateDir, 'keys'))
    await symlink(privateDir, join(publicDir, 'to-private'))
    const config = {
      roots: [
        { name: 'public', path: publicDir, isPublic: true },
        { name: 'private', path: privateDir, exclude: ['/keys'] },
      ],
    }
    const sandbox = await createSandbox(config)
    await assertSandboxError(sandbox.resolve('public', 'to-private/keys'), 'EXCLUDED')
    await assertSandboxError(sandbox.resolve('private', 'keys'), 'EXCLUDED')
  })

  test('根目录自己的规则只作用于该根目录', async () => {
    await writeFile(join(privateDir, 'docs'), '')
    const sandbox = await createSandbox({}, { publicExclude: ['docs'] })
    await assertSandboxError(sandbox.resolve('public', 'docs'), 'EXCLUDED')
    await sandbox.resolve('private', 'docs')
  })

  test('以 / 结尾的规则只排除文件夹', async () => {
    await writeFile(join(publicDir, 'build'), '')
    await mkdir(join(publicDir, 'docs', 'build'))
    const sandbox = await createSandbox({ exclude: ['build/'] })
    await sandbox.resolve('public', 'build')
    await assertSandboxError(sandbox.resolve('public', 'docs/build'), 'EXCLUDED')
  })

  test('! 规则重新包含被排除的文件', async () => {
    await writeFile(join(publicDir, 'keep.log'), '')
    await writeFile(join(publicDir, 'drop.log'), '')
    const sandbox = await createSandbox({ exclude: ['*.log', '!keep.log'] })
    await sandbox.resolve('public', 'keep.log')
    await assertSandboxError(sandbox.resolve('public', 'drop.log'), 'EXCLUDED')
  })

  test('回收站目录始终被排除，! 规则不能取消', async () => {
    await mkdir(join(publicDir, TRASH_DIRECTORY_NAME))
    const sandbox = await createSandbox({ exclude: [`!${TRASH_DIRECTORY_NAME}`] })
    await assertSandboxError(sandbox.resolve('public', TRASH_DIRECTORY_NAME), 'EXCLUDED')
  })
})

describe('新建位置', () => {
  test('返回父文件夹真实路径下的新名称', async () => {
    const sandbox = await createSandbox()
    const target = await sandbox.resolveCreateTarget('public', 'docs', 'new.txt', false)
    assert.equal(target.realPath, join(publicDir, 'docs', 'new.txt'))
    assert.deepEqual(target.segments, ['docs', 'new.txt'])
  })

  test('父文件夹不存在时返回 NOT_FOUND', async () => {
    const sandbox = await createSandbox()
    await assertSandboxError(
      sandbox.resolveCreateTarget('public', 'none', 'new.txt', false),
      'NOT_FOUND',
    )
  })

  test('名称不是单个路径段时返回 INVALID_PATH', async () => {
    const sandbox = await createSandbox()
    for (const name of ['', '.', '..', 'a/b', 'a\0b']) {
      await assertSandboxError(
        sandbox.resolveCreateTarget('public', '', name, false),
        'INVALID_PATH',
      )
    }
  })

  test('新名称命中排除规则时返回 EXCLUDED', async () => {
    const sandbox = await createSandbox({ exclude: ['node_modules/'] })
    await assertSandboxError(
      sandbox.resolveCreateTarget('public', 'docs', 'node_modules', true),
      'EXCLUDED',
    )
    await assertSandboxError(
      sandbox.resolveCreateTarget('public', '', TRASH_DIRECTORY_NAME, true),
      'EXCLUDED',
    )
  })

  test('父文件夹经符号链接在根目录之外时返回 OUTSIDE_ROOT', async () => {
    await symlink(outsideDir, join(publicDir, 'escape'))
    const sandbox = await createSandbox()
    await assertSandboxError(
      sandbox.resolveCreateTarget('public', 'escape', 'new.txt', false),
      'OUTSIDE_ROOT',
    )
  })
})

describe('列目录', () => {
  test('隐藏被排除的条目和指向根目录之外的链接', async () => {
    await mkdir(join(publicDir, '.git'))
    await mkdir(join(publicDir, TRASH_DIRECTORY_NAME))
    await writeFile(join(publicDir, 'visible.txt'), 'hello')
    await symlink(outsideDir, join(publicDir, 'escape'))
    await symlink(join(publicDir, '.git'), join(publicDir, 'repo-meta'))
    const sandbox = await createSandbox({ exclude: ['.git/'] })
    const entries = await sandbox.list(await sandbox.resolveDirectory('public', ''))
    const names = entries.map((entry) => entry.name).sort()
    assert.deepEqual(names, ['docs', 'visible.txt'])
  })

  test('按链接目标报告类型和所在根目录', async () => {
    await symlink(privateDir, join(publicDir, 'to-private'))
    await symlink(join(publicDir, 'docs', 'nested', 'a.txt'), join(publicDir, 'a-link'))
    const sandbox = await createSandbox()
    const entries = await sandbox.list(await sandbox.resolveDirectory('public', ''))
    const toPrivate = entries.find((entry) => entry.name === 'to-private')
    const fileLink = entries.find((entry) => entry.name === 'a-link')
    assert.equal(toPrivate?.kind, 'directory')
    assert.equal(toPrivate?.isSymlink, true)
    assert.deepEqual(toPrivate?.realLocation, { rootName: 'private', isPublic: false })
    assert.equal(fileLink?.kind, 'file')
    assert.equal(fileLink?.size, 1)
  })

  test('目标不存在的符号链接列为 other', async () => {
    await symlink(join(publicDir, 'missing'), join(publicDir, 'dangling'))
    const sandbox = await createSandbox()
    const entries = await sandbox.list(await sandbox.resolveDirectory('public', ''))
    const dangling = entries.find((entry) => entry.name === 'dangling')
    assert.equal(dangling?.kind, 'other')
    assert.equal(dangling?.realLocation, null)
  })
})
