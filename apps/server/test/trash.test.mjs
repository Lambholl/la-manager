import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth/password.ts'
import { configSchema } from '../src/config/schema.ts'
import { TRASH_DIRECTORY_NAME } from '../src/sandbox/exclusion.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)
const NOW_MS = 1_700_000_000_000
// 与 tmpdir 不在同一个文件系统时用来测跨文件系统的删除。
const OTHER_DEVICE_BASE = '/dev/shm'
const IS_OTHER_DEVICE_AVAILABLE = await stat(OTHER_DEVICE_BASE).then(
  async (stats) => stats.dev !== (await stat(tmpdir())).dev,
  () => false,
)

let base = ''
let otherDeviceBase = ''

/**
 * 按测试目录创建应用：files 根目录，全局排除 `.git/`。
 *
 * @param {Record<string, unknown>} [overrides] 覆盖配置的顶层键。
 * @param {Record<string, unknown>[]} [extraRoots]
 */
async function buildApp(overrides = {}, extraRoots = []) {
  const config = configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(base, 'data') },
    auth: { username: 'admin', passwordHash: PASSWORD_HASH },
    exclude: ['.git/'],
    roots: [{ name: 'files', path: join(base, 'files') }, ...extraRoots],
    ...overrides,
  })
  return createApp(config, {
    sessionKey: randomBytes(32),
    downloadLinkKey: randomBytes(32),
    sandbox: await Sandbox.create(config),
    clock: () => NOW_MS,
    isRequestLogEnabled: false,
  })
}

/**
 * 登录，返回以管理员身份发请求的函数。
 *
 * @param {import('fastify').FastifyInstance} app
 */
async function loginAs(app) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/session',
    payload: { username: 'admin', password: PASSWORD, isPersistent: false },
  })
  const cookie = String(response.headers['set-cookie']).split(';')[0]
  const csrfToken = response.json().csrfToken
  /** @param {{ method: string, url: string, payload?: unknown }} request */
  return (request) => app.inject({ ...request, headers: { cookie, 'x-csrf-token': csrfToken } })
}

/**
 * @param {ReturnType<typeof loginAs> extends Promise<infer T> ? T : never} send
 * @param {string} path
 * @param {boolean} [isPermanent]
 */
function remove(send, path, isPermanent) {
  return send({
    method: 'POST',
    url: '/api/roots/files/delete',
    payload: { path, isPermanent },
  })
}

/** @param {ReturnType<typeof loginAs> extends Promise<infer T> ? T : never} send */
async function listTrash(send) {
  return (await send({ method: 'GET', url: '/api/roots/files/trash' })).json().items
}

/** @param {...string} segments */
function inFiles(...segments) {
  return join(base, 'files', ...segments)
}

/** @param {string} path */
async function exists(path) {
  try {
    await lstat(path)
    return true
  } catch {
    return false
  }
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'la-manager-trash-'))
  await mkdir(inFiles('docs', 'nested'), { recursive: true })
  await mkdir(inFiles('project', '.git'), { recursive: true })
  await writeFile(inFiles('docs', 'a.txt'), 'a')
  await writeFile(inFiles('docs', 'nested', 'b.txt'), 'b')
  await writeFile(inFiles('project', '.git', 'config'), 'git')
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
  if (otherDeviceBase !== '') {
    await rm(otherDeviceBase, { recursive: true, force: true })
    otherDeviceBase = ''
  }
})

describe('权限', () => {
  test('访客对删除和回收站接口都得到 401', async () => {
    const app = await buildApp()
    const requests = [
      { method: 'POST', url: '/api/roots/files/delete', payload: {} },
      { method: 'GET', url: '/api/roots/files/trash' },
      { method: 'POST', url: '/api/roots/files/trash/restore', payload: {} },
      { method: 'POST', url: '/api/roots/files/trash/purge', payload: {} },
      { method: 'POST', url: '/api/roots/files/trash/empty' },
    ]
    for (const request of requests) {
      assert.equal((await app.inject(request)).statusCode, 401, request.url)
    }
  })
})

describe('删除', () => {
  test('回收站开启时移入回收站，列表给出原路径和删除时间，还原后回到原位', async () => {
    const send = await loginAs(await buildApp())
    assert.equal((await remove(send, 'docs')).statusCode, 204)
    assert.equal(await exists(inFiles('docs')), false)
    const [item] = await listTrash(send)
    assert.equal(item.path, 'docs')
    assert.equal(item.name, 'docs')
    assert.equal(item.kind, 'directory')
    assert.equal(item.deletedAtMs, NOW_MS)
    const restored = await send({
      method: 'POST',
      url: '/api/roots/files/trash/restore',
      payload: { id: item.id },
    })
    assert.equal(restored.json().path, 'docs')
    assert.equal(await readFile(inFiles('docs', 'nested', 'b.txt'), 'utf8'), 'b')
    assert.deepEqual(await listTrash(send), [])
  })

  test('回收站关闭或要求彻底删除时直接删除', async () => {
    const send = await loginAs(await buildApp())
    await remove(send, 'docs/a.txt', true)
    assert.equal(await exists(inFiles('docs', 'a.txt')), false)
    const disabled = await loginAs(await buildApp({ trash: { isEnabled: false } }))
    await remove(disabled, 'docs/nested')
    assert.equal(await exists(inFiles('docs', 'nested')), false)
    assert.deepEqual(await listTrash(send), [])
  })

  test('文件夹里有被排除的内容时返回 409 CONTAINS_EXCLUDED，文件夹不变', async () => {
    const send = await loginAs(await buildApp())
    for (const isPermanent of [false, true]) {
      const response = await remove(send, 'project', isPermanent)
      assert.equal(response.statusCode, 409)
      assert.equal(response.json().code, 'CONTAINS_EXCLUDED')
    }
    assert.equal(await readFile(inFiles('project', '.git', 'config'), 'utf8'), 'git')
  })

  test('删除指向文件夹的符号链接时只删链接本身', async () => {
    await symlink('docs', inFiles('docs-link'))
    const send = await loginAs(await buildApp())
    await remove(send, 'docs-link', true)
    assert.equal(await exists(inFiles('docs-link')), false)
    assert.equal(await readFile(inFiles('docs', 'a.txt'), 'utf8'), 'a')
  })

  test(
    '条目和回收站不在同一个文件系统时返回 409 CROSS_DEVICE，不留下回收站记录',
    { skip: IS_OTHER_DEVICE_AVAILABLE ? false : '没有与系统临时目录不同的文件系统' },
    async () => {
      otherDeviceBase = await mkdtemp(join(OTHER_DEVICE_BASE, 'la-manager-trash-'))
      await writeFile(join(otherDeviceBase, 'far.txt'), 'far')
      await symlink(otherDeviceBase, inFiles('mounted'))
      const send = await loginAs(await buildApp({}, [{ name: 'other', path: otherDeviceBase }]))
      const response = await remove(send, 'mounted/far.txt')
      assert.equal(response.json().code, 'CROSS_DEVICE')
      assert.equal(await readFile(join(otherDeviceBase, 'far.txt'), 'utf8'), 'far')
      assert.deepEqual(await readdir(inFiles(TRASH_DIRECTORY_NAME)), [])
    },
  )
})

describe('还原', () => {
  test('原文件夹已不存在时逐级重建', async () => {
    const send = await loginAs(await buildApp())
    await remove(send, 'docs/nested/b.txt')
    await rm(inFiles('docs'), { recursive: true })
    const [item] = await listTrash(send)
    const response = await send({
      method: 'POST',
      url: '/api/roots/files/trash/restore',
      payload: { id: item.id },
    })
    assert.equal(response.json().path, 'docs/nested/b.txt')
    assert.equal(await readFile(inFiles('docs', 'nested', 'b.txt'), 'utf8'), 'b')
  })

  test('原路径已被占用时默认返回 409，rename 改用编号名称，overwrite 把占用的条目移入回收站', async () => {
    const send = await loginAs(await buildApp())
    await remove(send, 'docs/a.txt')
    const [item] = await listTrash(send)
    await writeFile(inFiles('docs', 'a.txt'), 'new')
    const restore = (onConflict) =>
      send({
        method: 'POST',
        url: '/api/roots/files/trash/restore',
        payload: { id: item.id, onConflict },
      })
    assert.equal((await restore(undefined)).json().code, 'ALREADY_EXISTS')
    assert.equal((await restore('overwrite')).json().path, 'docs/a.txt')
    assert.equal(await readFile(inFiles('docs', 'a.txt'), 'utf8'), 'a')
    const [replaced] = await listTrash(send)
    const renamed = await send({
      method: 'POST',
      url: '/api/roots/files/trash/restore',
      payload: { id: replaced.id, onConflict: 'rename' },
    })
    assert.equal(renamed.json().path, 'docs/a (1).txt')
    assert.equal(await readFile(inFiles('docs', 'a (1).txt'), 'utf8'), 'new')
  })
})

describe('彻底删除和清空', () => {
  test('彻底删除一项只删这一项，清空删除全部', async () => {
    const send = await loginAs(await buildApp())
    await remove(send, 'docs/a.txt')
    await remove(send, 'docs/nested')
    const items = await listTrash(send)
    const file = items.find((item) => item.name === 'a.txt')
    const purged = await send({
      method: 'POST',
      url: '/api/roots/files/trash/purge',
      payload: { id: file.id },
    })
    assert.equal(purged.statusCode, 204)
    assert.deepEqual(
      (await listTrash(send)).map((item) => item.name),
      ['nested'],
    )
    await send({ method: 'POST', url: '/api/roots/files/trash/empty' })
    assert.deepEqual(await listTrash(send), [])
  })

  test('id 不是回收站生成的格式时返回 404，回收站之外的文件不受影响', async () => {
    const send = await loginAs(await buildApp())
    for (const id of ['../docs', '..', '']) {
      const response = await send({
        method: 'POST',
        url: '/api/roots/files/trash/purge',
        payload: { id },
      })
      assert.equal(response.statusCode, 404)
    }
    assert.equal(await exists(inFiles('docs', 'a.txt')), true)
  })

  test('有一项按原路径含被排除的内容时，清空返回 409 且什么都不删', async () => {
    const send = await loginAs(await buildApp())
    await remove(send, 'docs/a.txt')
    await remove(send, 'docs/nested')
    // 删除之后才新增的规则。
    const stricter = await loginAs(await buildApp({ exclude: ['.git/', 'b.txt'] }))
    const response = await stricter({ method: 'POST', url: '/api/roots/files/trash/empty' })
    assert.equal(response.json().code, 'CONTAINS_EXCLUDED')
    assert.equal((await listTrash(send)).length, 2)
  })
})
